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

test("separates evidence timings from ordinary runs and counts distinct targets on completed pairs", () => {
  const audited = {
    ...completed,
    evidenceEnabled: true,
    alWcagCriteria: [],
    ruleCounts: { axe: { "image-alt": 1, region: 1 }, accesslint: { "landmarks/region": 1 } },
    unresolvedNodes: { axe: 1, accesslint: 0 },
    criteriaDetail: [
      {
        criterion: "1.1.1",
        axeFound: true,
        alFound: false,
        axeRuleIds: ["image-alt"],
        alRuleIds: [],
        axeNodeCount: 1,
        alNodeCount: 0,
        axeElementCount: 1,
        alElementCount: 0,
        elementIntersection: 0,
        elementUnion: 1,
      },
    ],
  };
  const results = [audited, { ...audited, alStatus: "error" as const }];
  const summary = buildAggregateSummary(results, []);
  assert.equal(summary.evidenceEnabled, true);
  assert.deepEqual(summary.overlap?.pageCriteria, { both: 0, axeOnly: 1, alOnly: 0 });
  assert.deepEqual(summary.overlap?.elements, { both: 0, axeOnly: 1, alOnly: 0 });
  assert.deepEqual(summary.overlap?.unresolvedNodes, { axe: 1, accesslint: 0 });
  assert.deepEqual(summary.overlap?.unmapped, { axe: 1, accesslint: 1 });
  assert.equal(buildAggregateSummary([completed], []).overlap, undefined);
  assert.throws(() => buildAggregateSummary([audited, completed], []), /evidence/);
});

test("aggregation preserves the versions recorded during the audit", () => {
  const versions = {
    axe: "4.14.1",
    accesslint: "0.21.0",
    playwright: "1.66.1",
    chromium: "161.0.8219.4",
    node: "26.15.0",
  };
  const result = { ...completed, versions };
  assert.deepEqual(buildAggregateSummary([result], []).versions, versions);
  assert.equal(buildAggregateSummary([completed], []).versions, undefined);
  const other = { ...completed, versions: { ...versions, axe: "4.11.3" } };
  assert.throws(() => buildAggregateSummary([result, other], []), /different tested versions/);
});
