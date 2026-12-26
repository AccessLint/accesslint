/**
 * Real-world website benchmark using Playwright.
 * Audits sites from the CrUX top sites list with both axe-core and @accesslint/core,
 * collecting performance and concordance data.
 *
 * Usage: npm run bench:web [-- --size=5000 --concurrency=5 --timeout=30000 --seed=42 --shard=1/10]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { axeVersion, measureBundles } from "./web-bench/bundles.js";
import { chromium } from "playwright";
import playwrightPackage from "playwright/package.json" with { type: "json" };
import corePackage from "../../core/package.json" with { type: "json" };
import { downloadAndSample } from "./web-bench/sites.js";
import { auditSite } from "./web-bench/auditor.js";
import { calculateConcordance } from "./web-bench/concordance.js";
import { JsonlWriter, printSummary } from "./web-bench/reporter.js";
import type { SiteResult, BenchOptions } from "./web-bench/types.js";

function parseArg(name: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  return arg?.split("=")[1];
}

function integerArg(name: string, fallback: number, minimum = 1): number {
  const value = Number(parseArg(name) ?? fallback);
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`--${name} must be an integer of at least ${minimum}`);
  }
  return value;
}

// Parse --shard=INDEX/TOTAL (1-indexed)
const shardArg = parseArg("shard");
let shardIndex: number | undefined;
let shardTotal: number | undefined;
if (shardArg) {
  const parts = shardArg.split("/");
  if (parts.length !== 2)
    throw new Error(`Invalid --shard format: ${shardArg} (expected INDEX/TOTAL)`);
  shardIndex = parseInt(parts[0], 10);
  shardTotal = parseInt(parts[1], 10);
  if (isNaN(shardIndex) || isNaN(shardTotal) || shardIndex < 1 || shardIndex > shardTotal) {
    throw new Error(`Invalid --shard values: index=${shardIndex}, total=${shardTotal}`);
  }
}

const defaultOutput =
  shardIndex != null ? `results/web-bench-shard-${shardIndex}.jsonl` : "results/web-bench.jsonl";

const options: BenchOptions = {
  sampleSize: integerArg("size", 5000),
  concurrency: integerArg("concurrency", 5),
  timeout: integerArg("timeout", 30000),
  outputFile: parseArg("output") ?? defaultOutput,
  seed: parseArg("seed") === undefined ? undefined : integerArg("seed", 42, 0),
  shardIndex,
  shardTotal,
};

console.log(
  `\nWeb Benchmark: ${options.sampleSize} sites, concurrency=${options.concurrency}, timeout=${options.timeout}ms\n`,
);

// Download and sample sites
const samplePath = parseArg("sample");
const allSites: Awaited<ReturnType<typeof downloadAndSample>> = samplePath
  ? JSON.parse(readFileSync(samplePath, "utf8"))
  : await downloadAndSample(options.sampleSize, options.seed);
if (
  allSites.length !== options.sampleSize ||
  new Set(allSites.map((site) => site.origin)).size !== options.sampleSize
) {
  throw new Error(`Expected a sample of ${options.sampleSize} distinct origins`);
}
const saveSample = parseArg("save-sample");
if (saveSample) {
  writeFileSync(saveSample, JSON.stringify(allSites));
  process.exit(0);
}

// Apply sharding if requested
let sites = allSites;
if (options.shardIndex != null && options.shardTotal != null) {
  const chunkSize = Math.ceil(allSites.length / options.shardTotal);
  const start = (options.shardIndex - 1) * chunkSize;
  const end = Math.min(start + chunkSize, allSites.length);
  sites = allSites.slice(start, end);
  console.log(
    `Shard ${options.shardIndex}/${options.shardTotal}: sites ${start + 1}–${end} of ${allSites.length}`,
  );
}

// Launch browser
console.log("\nLaunching browser...");
const browser = await chromium.launch();
const versions = {
  axe: axeVersion,
  accesslint: corePackage.version,
  playwright: playwrightPackage.version,
  chromium: browser.version(),
  node: process.versions.node,
  bun: process.env.BENCH_BUN_VERSION,
  ubuntu: process.env.BENCH_UBUNTU_VERSION,
};
const bundles = measureBundles();
const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
});

// Set up output
const writer = new JsonlWriter(options.outputFile);
const captureEvidence =
  process.argv.includes("--evidence") || process.env.BENCH_EVIDENCE === "true";
const evidenceWriter = captureEvidence
  ? new JsonlWriter(options.outputFile + ".evidence.jsonl")
  : undefined;
const allResults: SiteResult[] = [];
let completed = 0;
const startTime = Date.now();

// Concurrency pool
async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
}

// Run audits
console.log(`\nAuditing ${sites.length} sites...\n`);

await runWithConcurrency(sites, options.concurrency, async (site) => {
  const { evidence, ...audit } = await auditSite(
    context,
    site.origin,
    site.rank,
    options.timeout,
    captureEvidence,
  );
  const result = { ...audit, versions, bundles, axeIframes: false };
  writer.write(result);
  evidenceWriter?.write({ ...result, evidence });
  allResults.push(result);
  completed++;

  const pct = ((completed / sites.length) * 100).toFixed(1);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
  const status = result.status === "ok" ? "ok" : `ERR: ${result.error?.slice(0, 40)}`;
  const origin = site.origin.length > 40 ? site.origin.slice(0, 40) + "..." : site.origin;
  process.stdout.write(
    `\r  [${String(completed).padStart(String(sites.length).length)}/${sites.length}] ${pct}% ${elapsed}s  ${origin.padEnd(44)} ${status}`,
  );
});

console.log("\n");

// Clean up
await writer.close();
await evidenceWriter?.close();
await browser.close();

// Calculate concordance and print summary
const concordance = calculateConcordance(allResults);
printSummary(allResults, concordance, options);
