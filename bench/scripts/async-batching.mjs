import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { fixtures, viewport } from "../src/controlled/fixtures.ts";
import { auditStableDocument } from "../src/web-bench/auditor.ts";

const [basePath, candidatePath, output, sample] = process.argv.slice(2);
assert.ok(
  basePath && candidatePath && output,
  "Expected baseline.js candidate.js output.jsonl [sample.json]",
);
const repeats = Number(process.env.REPEATS ?? 10);
const budget = Number(process.env.BUDGET ?? 12);
const baseBudget = Number(process.env.BASE_BUDGET ?? budget);
const balanced = process.env.BALANCED === "1";
const control = process.env.BASE_ASYNC === "1" ? "base-async" + baseBudget : "base-chunk";
const ariaButtons = Array.from({ length: 1200 }, (_, i) => {
  const pressed = i % 75 === 0 ? "wrong" : "mixed";
  const invalid = i % 150 === 0 ? ' aria-bad="1" aria-controls="missing"' : "";
  const labels =
    i % 100 === 0
      ? '<div aria-label="Unnecessary">Entry</div><div hidden aria-label="Skipped"></div>'
      : "";
  return `<button aria-current="page" aria-busy="false" aria-pressed="${pressed}" aria-expanded="true" aria-haspopup="dialog"${invalid}>Choose ${i}</button>${labels}`;
}).join("");
const cases = {
  ...fixtures,
  aria: ariaButtons.repeat(5),
  ariaSmall: ariaButtons,
  wide: "<i></i>".repeat(10000),
  nested: '<a href="#action"><span role="button" tabindex="0">Details</span></a>'.repeat(600),
  labels: Array.from(
    { length: 500 },
    (_, i) =>
      `<label for="field${i}">First</label><label for="field${i}">Last</label><input id="field${i}" aria-label="Other">`,
  ).join(""),
  cards:
    "<section><article><div><p>Card <strong>details</strong></p></div></article></section>".repeat(
      400,
    ),
  findings: '<p style="color:#aaa">Details</p>'.repeat(800),
  fields: '<label>Name <input value="Example"></label>'.repeat(350),
};
const modes = (process.env.MODES ?? "sync,chunk,async4,async8,async12,timer12").split(",");
assert.ok(Number.isInteger(repeats) && repeats > 0);
assert.ok(Number.isInteger(budget) && budget > 0);
assert.ok(Number.isInteger(baseBudget) && baseBudget > 0);
for (const mode of modes) {
  assert.match(mode, /^(sync|chunk|(async|public|timer)[1-9]\d*)$/);
}
const bundles = [basePath, candidatePath].map((path) => {
  const code = readFileSync(path, "utf8");
  return {
    path,
    bytes: Buffer.byteLength(code),
    gzip: gzipSync(code).length,
    hash: createHash("sha256").update(code).digest("hex"),
    code,
  };
});
const scripts = bundles.map(({ code }, index) => ({
  content: `window.auditFactory${index} = function(globalThis, setTimeout, MessageChannel) { ${code}\nreturn AccessLint; }`,
}));

async function compare({ order, live, probe, balanced }) {
  if (balanced) {
    await document.fonts.ready;
    for (const animation of document.getAnimations()) animation.pause();
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  let began;
  let slices;
  const pause = () => slices.push(performance.now() - began);
  const resume = () => {
    began = performance.now();
  };
  const timer = (callback, delay) => {
    pause();
    return setTimeout(() => {
      resume();
      callback();
    }, delay);
  };
  class TimedChannel extends MessageChannel {
    constructor() {
      super();
      pause();
      this.port1.addEventListener("message", resume);
    }
  }
  const reference = window.auditFactory0({ CSS }, timer, TimedChannel);
  const native = order.some((mode) => mode.startsWith("public"));
  const fallback = order.some((mode) => mode.startsWith("timer"));
  const candidate = window.auditFactory1(
    { CSS },
    native ? setTimeout : timer,
    fallback ? undefined : native ? MessageChannel : TimedChannel,
  );
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  let unstable = false;
  let probes = order.length;
  const observer = new MutationObserver((records) => {
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const node = record.addedNodes[0];
      const next = records[i + 1];
      if (
        probes &&
        record.target === document.body &&
        node?.outerHTML === "<div></div>" &&
        record.addedNodes.length === 1 &&
        !record.removedNodes.length &&
        next?.target === document.body &&
        next.removedNodes.length === 1 &&
        next.removedNodes[0] === node &&
        !next.addedNodes.length
      ) {
        probes--;
        i++;
      } else unstable = true;
    }
  });
  const roots = [document];
  let elements = 0;
  for (const root of roots) {
    observer.observe(root, {
      subtree: true,
      attributes: true,
      childList: true,
      characterData: true,
    });
    for (const el of root.querySelectorAll("*")) {
      elements++;
      if (el.shadowRoot) roots.push(el.shadowRoot);
    }
  }
  const results = {};
  const audits = [];
  const sequence = balanced ? [...order, ...order.slice().reverse(), ...order] : order;
  for (const mode of sequence) {
    const engine = mode.startsWith("base") ? reference : candidate;
    const budgetMs = Number(mode.replace(/\D/g, ""));
    const measurements = (results[mode] ??= []);
    const ruleCount = engine.getActiveRules().length;
    for (let round = 0; round < (live || probe ? 1 : 2); round++) {
      const tasks = [];
      const jobs = new PerformanceObserver((list) => tasks.push(...list.getEntries()));
      jobs.observe({ type: "longtask" });
      await tick();
      let input;
      slices = [];
      if (probe)
        setTimeout(() => {
          input = performance.now();
        }, 0);
      const start = performance.now();
      began = start;
      let result;
      if (mode === "sync" || mode === "base-sync") {
        result = engine.runAudit(document);
      } else if (mode === "chunk" || mode === "base-chunk") {
        const audit = engine.createChunkedAudit(document);
        while (audit.processChunk(12)) {
          pause();
          await tick();
          resume();
        }
        result = {
          violations: audit.getViolations(),
          skippedRules: audit.getSkippedRules(),
          ruleCount,
        };
      } else {
        result = await engine.runAuditAsync(document, { budgetMs });
      }
      const end = performance.now();
      slices.push(end - began);
      audits.push(result);
      await tick();
      tasks.push(...jobs.takeRecords());
      jobs.disconnect();
      const blocking = tasks.reduce(
        (sum, task) =>
          sum +
          Math.max(
            0,
            Math.min(end, task.startTime + task.duration) - Math.max(start, task.startTime) - 50,
          ),
        0,
      );
      const active = slices.reduce((sum, ms) => sum + ms, 0);
      measurements.push({
        wall: end - start,
        ...(!mode.startsWith("public") && {
          longest: Math.max(...slices),
          slices,
          active,
          wait: end - start - active,
        }),
        blocking,
        longTasks: tasks.length,
        count: result.violations.length,
        skipped: result.skippedRules.map((r) => r.ruleId),
        ...(probe ? { inputDelay: input - start, inputBeforeFinish: input < end } : {}),
      });
    }
  }
  observer.disconnect();
  if (unstable) return { unstable: true };
  const expected = live ? audits[0] : reference.runAudit(document);
  const serialize = ({ ruleCount, skippedRules, violations }) =>
    JSON.stringify({ ruleCount, skippedRules, violations }, (key, value) =>
      key === "element" ? undefined : value,
    );
  const expectedJson = serialize(expected);
  const match = audits.every(
    (result) =>
      serialize(result) === expectedJson &&
      result.violations.every((v, i) => v.element === expected.violations[i].element),
  );
  return { elements, match, results };
}

const browser = await chromium.launch();
const record = (row) => appendFileSync(output, JSON.stringify(row) + "\n");
try {
  writeFileSync(
    output,
    JSON.stringify({
      chromium: browser.version(),
      node: process.version,
      viewport,
      bundles: bundles.map(({ code: _code, ...meta }) => meta),
      repeats,
      modes,
      budget,
      sample,
      balanced,
      control,
      probe: !!process.env.PROBE,
      baselineCommit: process.env.BASELINE_COMMIT,
      candidateCommit: process.env.CANDIDATE_COMMIT,
    }) + "\n",
    { flag: "wx" },
  );
  if (sample) {
    const sites = JSON.parse(readFileSync(sample, "utf8"));
    let next = 0;
    let done = 0;
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        while (next < sites.length) {
          const index = next++;
          const { origin } = sites[index];
          const page = await browser.newPage({
            ignoreHTTPSErrors: true,
            viewport,
            userAgent:
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          });
          page.setDefaultTimeout(15000);
          const order = [control, "async" + budget];
          if (index % 2) order.reverse();
          let attempts = 0;
          const timer = setTimeout(() => page.close().catch(() => {}), 30000);
          try {
            const result = await auditStableDocument(
              page,
              origin,
              (_, attempt) => {
                attempts = attempt;
                return page.evaluate(compare, { order, live: true, balanced });
              },
              scripts,
            );
            record({ origin, order, attempts, ...result });
          } catch (error) {
            record({ origin, order, attempts, error: error.message.split("\n")[0] });
          } finally {
            clearTimeout(timer);
            await page.close().catch(() => {});
          }
          if (++done % 25 === 0) console.log(done, "of", sites.length);
        }
      }),
    );
  } else {
    for (const fixture of (process.env.FIXTURES ?? Object.keys(cases).join(",")).split(",")) {
      assert.ok(Object.hasOwn(cases, fixture), `Unknown fixture ${fixture}`);
      for (let i = 0; i < repeats; i++) {
        const order = ["base-sync", control, ...modes];
        if (i % 2) order.reverse();
        for (const mode of order) {
          const page = await browser.newPage({ offline: true, viewport });
          try {
            await page.setContent(`<!doctype html><html lang="en"><title>Benchmark</title>
              <body><main><h1>Orders</h1>${cases[fixture]}</main></body></html>`);
            for (const script of scripts) await page.addScriptTag(script);
            await page.evaluate(() => document.body.getBoundingClientRect());
            const result = await page.evaluate(compare, {
              order: [mode],
              probe: !!process.env.PROBE,
            });
            assert.ok(result.match, JSON.stringify({ fixture, mode, result }));
            record({ fixture, i, mode, ...result });
          } finally {
            await page.close();
          }
        }
      }
      console.log(fixture, repeats, "rounds");
    }
  }
} finally {
  await browser.close();
}
