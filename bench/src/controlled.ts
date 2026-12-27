import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import playwright from "playwright/package.json" with { type: "json" };
import core from "../../core/package.json" with { type: "json" };
import { AXE_PATH, AL_PATH, axeVersion } from "./web-bench/bundles.js";
import { measureAudit, type AuditTiming } from "./measure-audit.js";
import { asyncProtocol } from "./web-bench/performance.js";
import { fixtures, viewport } from "./controlled/fixtures.js";
import { repeats, summarize, type Pair } from "./controlled/summary.js";

declare const axe: typeof import("axe-core");
declare const AccessLintCore: { version: string };

const bundles = {
  axe: readFileSync(AXE_PATH, "utf8"),
  accesslint: readFileSync(AL_PATH, "utf8"),
};
type Tool = keyof typeof bundles;

function audit(page: Page, tool: Tool) {
  return page.evaluate<AuditTiming>(
    `(${measureAudit.toString()})("${tool}", ${JSON.stringify(asyncProtocol)}, 12000).then(({ timing }) => timing)`,
  );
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
    JSON.stringify({ versions, asyncProtocol, viewport, results }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
