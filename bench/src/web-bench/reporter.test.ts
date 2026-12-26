import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateConcordance } from "./concordance.js";
import { buildAggregateSummary } from "./reporter.js";
import type { SiteResult } from "./types.js";

const completed: SiteResult = {
  origin: "https://example.com",
  rank: 1,
  status: "ok",
  domElementCount: 20,
  axeTimeMs: 250,
  alTimeMs: 30,
  axeStatus: "ok",
  alStatus: "ok",
  axeError: null,
  alError: null,
  axeViolationCount: 2,
  alViolationCount: 1,
  axeWcagCriteria: ["1.1.1"],
  alWcagCriteria: ["1.1.1"],
  criteriaDetail: [],
  timestamp: "2026-12-26T00:00:00Z",
};

const failed: SiteResult[] = [
  { ...completed, status: "error", error: "HTTP 403", axeTimeMs: 0, alTimeMs: 0 },
  { ...completed, axeStatus: "error", axeTimeMs: -1, axeWcagCriteria: [] },
  { ...completed, alStatus: "error", alTimeMs: -1, alWcagCriteria: [] },
];

test("timings, violation counts and agreement use the same completed pairs", () => {
  const results = [completed, ...failed];
  const report = buildAggregateSummary(results, calculateConcordance(results));

  assert.equal(report.totalSites, 4);
  assert.equal(report.okSites, 1);
  assert.equal(report.errorSites, 3);
  assert.equal(report.axeStats.median, 250);
  assert.equal(report.alStats.median, 30);
  assert.equal(report.axeViolationsTotal, 2);
  assert.equal(report.alViolationsTotal, 1);
  assert.equal(report.concordance[0].sampleSize, 1);
});

test("a run without completed pairs cannot produce a performance report", () => {
  assert.throws(() => buildAggregateSummary(failed, []), /No sites completed both audits/);
});
