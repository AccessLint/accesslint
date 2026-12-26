import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import playwright from "playwright/package.json" with { type: "json" };
import core from "../../core/package.json" with { type: "json" };
import { AXE_PATH, AL_PATH, axeVersion } from "./web-bench/bundles.js";
import { repeats, summarize, type Pair } from "./controlled/summary.js";

declare const axe: typeof import("axe-core");
declare const AccessLintCore: { version: string; runAudit(document: Document): unknown };

const fixtures = {
  forms: `<form>${'<label>Email <input type="email"></label><select><option>Home</option></select>'.repeat(12)}<button>Save</button></form>`,
  components: `<iframe title="Details" srcdoc="<button></button>"></iframe>
    <script>
      for (let i = 0; i < 60; i++) {
        const card = document.querySelector('main').appendChild(document.createElement('article'));
        card.attachShadow({mode:'open'}).innerHTML = '<h2>Order</h2><button></button><a href="#">Details</a>';
      }
    </script>`,
  table: `<table><tr><th>Item</th><th>Units</th><th>Price</th><th>Status</th></tr>
    ${'<tr><td>Chair</td><td>2</td><td>$49</td><td style="color:#aaa">In stock</td></tr>'.repeat(600)}
    </table>`,
};

const bundles = {
  axe: readFileSync(AXE_PATH, "utf8"),
  accesslint: readFileSync(AL_PATH, "utf8"),
};
type Tool = keyof typeof bundles;
const viewport = { width: 1280, height: 720 };

function audit(page: Page, tool: Tool) {
  return page.evaluate(async (engine) => {
    if (!PerformanceObserver.supportedEntryTypes.includes("longtask")) {
      throw new Error("The controlled benchmark requires long task reporting");
    }
    const tasks: PerformanceEntry[] = [];
    const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries()));
    observer.observe({ type: "longtask" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const start = performance.now();
    if (engine === "axe") {
      await axe.run(document, { resultTypes: ["violations"], elementRef: true, iframes: false });
    } else {
      AccessLintCore.runAudit(document);
    }
    const end = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 0));
    tasks.push(...observer.takeRecords());
    observer.disconnect();
    const blockingMs = tasks.reduce((total, task) => {
      const overlap =
        Math.min(end, task.startTime + task.duration) - Math.max(start, task.startTime);
      return total + Math.max(0, overlap - 50);
    }, 0);
    return { elapsedMs: end - start, blockingMs };
  }, tool);
}

const browser = await chromium.launch();
async function measure(html: string, tool: Tool) {
  const page = await browser.newPage({ offline: true, viewport });
  try {
    await page.setContent(`<!doctype html><html lang="en"><title>Benchmark</title>
      <body><main><h1>Orders</h1>${html}</main></body></html>`);
    const { setupMs, version } = await page.evaluate(
      ({ code, engine }) => {
        document.body.getBoundingClientRect();
        const script = document.createElement("script");
        script.textContent = code;
        const start = performance.now();
        document.head.appendChild(script);
        const setupMs = performance.now() - start;
        return { setupMs, version: engine === "axe" ? axe.version : AccessLintCore.version };
      },
      { code: bundles[tool], engine: tool },
    );
    assert.equal(version, tool === "axe" ? axeVersion : core.version);
    const first = await audit(page, tool);
    const repeat = await audit(page, tool);
    return { setupMs, first, repeat };
  } finally {
    await page.close();
  }
}

try {
  const versions = {
    axe: axeVersion,
    accesslint: core.version,
    chromium: browser.version(),
    playwright: playwright.version,
    node: process.versions.node,
  };
  console.log(versions);
  const results = [];
  for (const [fixture, html] of Object.entries(fixtures)) {
    const pairs: Pair[] = [];
    for (let i = 0; i < repeats; i++) {
      const axeFirst = i % 2 === 0;
      const first = await measure(html, axeFirst ? "axe" : "accesslint");
      const second = await measure(html, axeFirst ? "accesslint" : "axe");
      pairs.push({
        axeFirst,
        axe: axeFirst ? first : second,
        accesslint: axeFirst ? second : first,
      });
    }
    const summary = summarize(pairs);
    results.push({ fixture, summary, pairs });
    console.log(
      `${fixture} setup took ${summary.axeSetupMs} ms for axe-core and ${summary.accesslintSetupMs} ms for AccessLint`,
    );
    console.table(summary.audits);
  }
  mkdirSync("results", { recursive: true });
  writeFileSync(
    "results/controlled.json",
    JSON.stringify({ versions, viewport, results }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
