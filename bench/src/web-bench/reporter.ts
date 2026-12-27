import { createWriteStream, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { median, summarizePerformance } from "./performance.js";
import type { SiteAudit, SiteResult, CriterionConcordance, BenchOptions } from "./types.js";

export class JsonlWriter {
  private stream: ReturnType<typeof createWriteStream>;

  constructor(filePath: string) {
    mkdirSync(dirname(filePath), { recursive: true });
    this.stream = createWriteStream(filePath, { flags: "w" });
  }

  write(result: SiteAudit): void {
    this.stream.write(JSON.stringify(result) + "\n");
  }

  close(): Promise<void> {
    return new Promise((resolve) => this.stream.end(resolve));
  }
}

function percentile(values: number[], p: number): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function fmtMs(ms: number): string {
  return ms < 1 ? `${(ms * 1000).toFixed(0)}µs` : `${ms.toFixed(0)}ms`;
}

/** Full performance stat set reported at both per-run and aggregate levels. */
export interface PerfStats {
  mean: number;
  median: number;
  p95: number;
  min: number;
  max: number;
}

export function buildPerfStats(times: number[]): PerfStats {
  return {
    mean: Math.round(mean(times)),
    median: Math.round(median(times)),
    p95: Math.round(percentile(times, 95)),
    min: Math.round(Math.min(...times)),
    max: Math.round(Math.max(...times)),
  };
}

/**
 * JSON-shaped summary. The aggregate script writes this to `summary.json`;
 * downstream HTML generators read it. Keys parallel the Performance table
 * printed by `printSummary` so anyone reading either representation gets
 * the same picture.
 */
export interface AggregateSummary {
  versions?: SiteResult["versions"];
  evidenceEnabled: boolean;
  performance?: ReturnType<typeof summarizePerformance>;
  overlap?: ReturnType<typeof summarizeOverlap>;
  totalSites: number;
  okSites: number;
  errorSites: number;
  axeStats: PerfStats;
  alStats: PerfStats;
  axeViolationsTotal: number;
  alViolationsTotal: number;
  concordance: CriterionConcordance[];
  generatedAt: string;
}

function bothAuditsSucceeded(result: SiteResult): boolean {
  return result.status === "ok" && result.axeStatus === "ok" && result.alStatus === "ok";
}

function runMetadata(results: SiteResult[]) {
  const versions = results[0]?.versions;
  const evidenceEnabled = results[0]?.evidenceEnabled ?? false;
  if (results.some((result) => (result.evidenceEnabled ?? false) !== evidenceEnabled)) {
    throw new Error("Cannot combine benchmark runs with different evidence settings");
  }
  if (results.some((result) => !isDeepStrictEqual(result.versions, versions))) {
    throw new Error("Cannot combine benchmark results with different tested versions");
  }
  return { versions, evidenceEnabled };
}

function summarizeOverlap(results: SiteResult[]) {
  const pageCriteria = { both: 0, axeOnly: 0, alOnly: 0 };
  const elements = { both: 0, axeOnly: 0, alOnly: 0 };
  const unmapped = { axe: 0, accesslint: 0 };
  const unresolvedNodes = { axe: 0, accesslint: 0 };
  for (const { criteriaDetail, ruleCounts, unresolvedNodes: missing } of results) {
    if (!ruleCounts || !missing) return undefined;
    const axeRules = new Set(criteriaDetail.flatMap((d) => d.axeRuleIds));
    const alRules = new Set(criteriaDetail.flatMap((d) => d.alRuleIds));
    for (const [id, count] of Object.entries(ruleCounts.axe)) {
      if (!axeRules.has(id)) unmapped.axe += count;
    }
    for (const [id, count] of Object.entries(ruleCounts.accesslint)) {
      if (!alRules.has(id)) unmapped.accesslint += count;
    }
    unresolvedNodes.axe += missing.axe;
    unresolvedNodes.accesslint += missing.accesslint;
    for (const d of criteriaDetail) {
      if (d.axeElementCount == null || d.alElementCount == null) return undefined;
      if (d.axeFound && d.alFound) pageCriteria.both++;
      else if (d.axeFound) pageCriteria.axeOnly++;
      else pageCriteria.alOnly++;
      elements.both += d.elementIntersection;
      elements.axeOnly += d.axeElementCount - d.elementIntersection;
      elements.alOnly += d.alElementCount - d.elementIntersection;
    }
  }
  return { pageCriteria, elements, unmapped, unresolvedNodes };
}

export function buildAggregateSummary(
  results: SiteResult[],
  concordance: CriterionConcordance[],
): AggregateSummary {
  const ok = results.filter(bothAuditsSucceeded);
  if (!ok.length) throw new Error("No sites completed both audits");
  return {
    ...runMetadata(results),
    overlap: summarizeOverlap(ok),
    performance: summarizePerformance(results, ok),
    totalSites: results.length,
    okSites: ok.length,
    errorSites: results.length - ok.length,
    axeStats: buildPerfStats(ok.map((r) => r.axeTimeMs)),
    alStats: buildPerfStats(ok.map((r) => r.alTimeMs)),
    axeViolationsTotal: ok.reduce((s, r) => s + r.axeViolationCount, 0),
    alViolationsTotal: ok.reduce((s, r) => s + r.alViolationCount, 0),
    concordance,
    generatedAt: new Date().toISOString(),
  };
}

export function printSummary(
  results: SiteResult[],
  concordance: CriterionConcordance[],
  options: BenchOptions,
): void {
  const ok = results.filter(bothAuditsSucceeded);

  console.log("\n" + "=".repeat(70));
  console.log(`  Web Benchmark Summary`);
  console.log("=".repeat(70));

  const { versions, evidenceEnabled } = runMetadata(results);
  if (evidenceEnabled) console.log("  Evidence enabled, including full axe incomplete results");
  if (versions) {
    console.log(`  axe-core ${versions.axe}, @accesslint/core ${versions.accesslint}`);
    console.log(
      `  Playwright ${versions.playwright}, Chromium ${versions.chromium}, Node ${versions.node}`,
    );
  }

  console.log(`\n  Sites tested:    ${results.length}`);
  console.log(`    Successful:    ${ok.length}`);
  console.log(`    Errors:        ${results.length - ok.length}`);

  if (ok.length === 0) {
    console.log("\n  No successful audits to report.");
    return;
  }

  // DOM element counts (diagnostic for SPA/empty-page detection)
  const domCounts = ok.map((r) => r.domElementCount);
  const nearEmpty = ok.filter((r) => r.domElementCount < 10);
  console.log("\n  DOM Element Counts");
  console.log(`    Median:          ${median(domCounts).toLocaleString()}`);
  console.log(`    P95:             ${percentile(domCounts, 95).toLocaleString()}`);
  console.log(`    Max:             ${Math.max(...domCounts).toLocaleString()}`);
  console.log(`    Near-empty (<10): ${nearEmpty.length}`);

  // Audit-specific errors
  const axeErrors = results.filter((r) => r.status === "ok" && r.axeStatus === "error");
  const alErrors = results.filter((r) => r.status === "ok" && r.alStatus === "error");
  if (axeErrors.length > 0 || alErrors.length > 0) {
    console.log("\n  Audit Errors (on otherwise successful pages)");
    console.log(`    axe-core errors:   ${axeErrors.length}`);
    console.log(`    @accesslint errors: ${alErrors.length}`);
  }

  // Performance
  const axeTimes = ok.map((r) => r.axeTimeMs);
  const alTimes = ok.map((r) => r.alTimeMs);

  console.log("\n  Performance (ms)");
  console.log(`  ${"".padEnd(18)} ${"axe-core".padStart(10)}  ${"@accesslint".padStart(12)}`);
  console.log(
    `  ${"Mean".padEnd(18)} ${fmtMs(mean(axeTimes)).padStart(10)}  ${fmtMs(mean(alTimes)).padStart(12)}`,
  );
  console.log(
    `  ${"Median".padEnd(18)} ${fmtMs(median(axeTimes)).padStart(10)}  ${fmtMs(median(alTimes)).padStart(12)}`,
  );
  console.log(
    `  ${"P95".padEnd(18)} ${fmtMs(percentile(axeTimes, 95)).padStart(10)}  ${fmtMs(percentile(alTimes, 95)).padStart(12)}`,
  );
  console.log(
    `  ${"Min".padEnd(18)} ${fmtMs(Math.min(...axeTimes)).padStart(10)}  ${fmtMs(Math.min(...alTimes)).padStart(12)}`,
  );
  console.log(
    `  ${"Max".padEnd(18)} ${fmtMs(Math.max(...axeTimes)).padStart(10)}  ${fmtMs(Math.max(...alTimes)).padStart(12)}`,
  );

  const performance = summarizePerformance(results, ok);
  if (performance) {
    const { medianSpeedup, medianSavedMs, fasterPages, bundles } = performance;
    console.log(`  Median per-page time ratio (axe-core / AccessLint)  ${medianSpeedup}×`);
    console.log(
      `  Median time saved  ${medianSavedMs} ms, AccessLint faster on ${fasterPages} of ${ok.length} pages`,
    );
    const asyncAudits = performance.asyncAudits;
    if (asyncAudits) {
      console.log("  Async audit responsiveness");
      for (const tool of ["axe", "al"] as const) {
        const metrics = asyncAudits[tool];
        console.log(
          `  ${tool === "axe" ? "axe-core" : "@accesslint/core"} completed ${metrics.completedPages}/${asyncAudits.attemptedPages} audits`,
        );
        console.log(
          `    Median blocking ${metrics.medianBlockingMs} ms, p95 longest task ${metrics.p95LongestTaskMs} ms`,
        );
        console.log(
          `    ${metrics.noLongTaskPages}/${ok.length} without long tasks, p95 peak timer delay ${metrics.p95EventLoopDelayMs} ms`,
        );
      }
    }
    for (const [tool, size] of Object.entries(bundles)) {
      console.log(`  ${tool} browser bundle  ${size.bytes} bytes, ${size.gzipBytes} bytes gzipped`);
    }
  }

  // Violation counts
  const axeViolTotal = ok.reduce((s, r) => s + r.axeViolationCount, 0);
  const alViolTotal = ok.reduce((s, r) => s + r.alViolationCount, 0);
  console.log(`\n  Total violations found`);
  console.log(`    axe-core:        ${axeViolTotal.toLocaleString()}`);
  console.log(`    @accesslint:     ${alViolTotal.toLocaleString()}`);

  // Concordance
  if (concordance.length > 0) {
    console.log("\n  Concordance by WCAG Criterion");
    console.log(
      `  ${"Criterion".padEnd(12)} ${"Both".padStart(6)} ${"Axe".padStart(6)} ${"accesslint".padStart(10)} ${"None".padStart(6)} ${"n".padStart(6)} ${"Axe↔accesslint".padStart(14)} ${"PABAK".padStart(7)} ${"Depth".padStart(7)} ${"Jacc".padStart(6)} ${"95% CI".padStart(16)}`,
    );
    console.log(`  ${"-".repeat(90)}`);

    // Sort by most common criteria first (both + axeOnly + alOnly desc)
    const sorted = concordance
      .slice()
      .sort((a, b) => b.both + b.axeOnly + b.alOnly - (a.both + a.axeOnly + a.alOnly));

    for (const c of sorted) {
      const ci = `[${c.kappaCI[0].toFixed(2)},${c.kappaCI[1].toFixed(2)}]`;
      console.log(
        `  ${c.criterion.padEnd(12)} ${String(c.both).padStart(6)} ${String(c.axeOnly).padStart(6)} ${String(c.alOnly).padStart(10)} ${String(c.neither).padStart(6)} ${String(c.sampleSize).padStart(6)} ${c.axeAlKappa.toFixed(2).padStart(14)} ${c.pabak.toFixed(2).padStart(7)} ${c.medianDepthRatio.toFixed(2).padStart(7)} ${c.medianJaccard.toFixed(2).padStart(6)} ${ci.padStart(16)}`,
      );
    }

    const simpleMeanKappa = mean(concordance.map((c) => c.axeAlKappa));
    // Weighted mean: weight each criterion's kappa by detection count
    const totalWeight = concordance.reduce((s, c) => s + c.both + c.axeOnly + c.alOnly, 0);
    const weightedMeanKappa =
      totalWeight > 0
        ? concordance.reduce((s, c) => s + c.axeAlKappa * (c.both + c.axeOnly + c.alOnly), 0) /
          totalWeight
        : 0;

    console.log(`\n  Mean kappa (simple):   ${simpleMeanKappa.toFixed(2)}`);
    console.log(`  Mean kappa (weighted): ${weightedMeanKappa.toFixed(2)}`);
  }

  console.log(`\n  Results written to: ${options.outputFile}`);
  console.log("=".repeat(70) + "\n");
}
