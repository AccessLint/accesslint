import assert from "node:assert/strict";
import test from "node:test";
import { buildBenchData } from "./bench-data.mjs";

const criteria = ["4.1.2", "1.4.3", "2.4.4", "1.1.1", "1.3.1", "1.4.4", "3.1.1", "2.1.1"];

function fixture() {
  const versions = {
    axe: "4.15.0",
    accesslint: "0.22.0",
    playwright: "1.67.1",
    chromium: "162.0.8300.1",
    node: "26.16.0",
    ubuntu: "26.04",
    bun: "1.5.1",
  };
  const results = ["first", "second", "casino", "fourth"].map((host, i) => {
    const axeFound = i !== 3;
    const alFound = i !== 2;
    return {
      origin: "https://" + host + ".example",
      rank: 4 - i,
      timestamp: "2026-06-01T23:30:00.000Z",
      versions: { ...versions },
      status: "ok",
      axeStatus: "ok",
      alStatus: "ok",
      axeTimeMs: [7, 10, 11, 14][i],
      alTimeMs: [1, 1.1, 1.5, 2][i],
      axeViolationCount: axeFound ? 8 : 0,
      alViolationCount: alFound ? 8 : 0,
      axeWcagCriteria: axeFound ? criteria : [],
      alWcagCriteria: alFound ? criteria : [],
      criteriaDetail: criteria.map((criterion) => ({
        criterion,
        axeFound,
        alFound,
        axeRuleIds: axeFound ? ["some-rule"] : [],
        alRuleIds: alFound ? ["group/some-rule"] : [],
        axeNodeCount: Number(axeFound),
        alNodeCount: Number(alFound),
      })),
    };
  });
  results.push({
    ...results[0],
    origin: "https://timeout.example",
    timestamp: "2026-06-02T00:00:00.000Z",
    axeStatus: "error",
    axeTimeMs: -1,
    axeViolationCount: 0,
    axeWcagCriteria: [],
    criteriaDetail: [],
  });
  return {
    runId: "12345678",
    commit: "a".repeat(40),
    sample: results.map(({ origin, rank }) => ({ origin, rank })).reverse(),
    results,
    summary: {
      totalSites: 5,
      okSites: 4,
      errorSites: 1,
      versions,
      axeStats: { mean: 11, median: 11, p95: 14, min: 7, max: 14 },
      alStats: { mean: 1, median: 1, p95: 2, min: 1, max: 2 },
      axeViolationsTotal: 24,
      alViolationsTotal: 24,
      concordance: criteria.map((criterion) => ({
        criterion,
        both: 2,
        axeOnly: 1,
        alOnly: 1,
        neither: 0,
        sampleSize: 4,
      })),
    },
  };
}

test("uses paired audits and unrounded medians, with the run's versions and latest date", () => {
  const input = fixture();
  const { summary, pages } = buildBenchData(input);
  assert.equal(summary.totalSites, 5);
  assert.equal(summary.okSites, 4);
  assert.equal(summary.axeSpeedup, 8.1);
  assert.deepEqual(summary.speedChart.values, [11, 1]);
  assert.equal(summary.dateIso, "2026-06-02");
  assert.equal(summary.commit, input.commit);
  assert.equal(summary.runId, input.runId);
  assert.equal(summary.alVersion, input.summary.versions.accesslint);
  assert.equal(summary.axeVersion, input.summary.versions.axe);
  assert.equal(summary.bunVersion, input.summary.versions.bun);
  assert.equal(summary.ubuntuVersion, input.summary.versions.ubuntu);
  assert.equal(summary.confirmationPct, 67);
  assert.deepEqual(
    pages.map((page) => page.criterion),
    criteria,
  );
  assert.deepEqual(summary.concordanceChart.axeConfirms, Array(8).fill(2));
  assert.deepEqual(pages[0].rules.al, [{ ruleId: "group/some-rule", count: 3 }]);
  assert.deepEqual(pages[0].examples.axeOnly, { total: 1, items: [] });
  assert.equal(pages[0].examples.both.items[0].origin, input.results[1].origin);
  assert.deepEqual(buildBenchData({ ...input, results: input.results.reverse() }), {
    summary,
    pages,
  });
});

test("preserves the exact AccessLint release candidate across paired audits", () => {
  const input = fixture();
  input.summary.versions.accesslint = "1.0.0-rc.1";
  for (const result of input.results) result.versions.accesslint = "1.0.0-rc.1";
  assert.equal(buildBenchData(input).summary.alVersion, "1.0.0-rc.1");
  input.results[0].versions.accesslint = "1.0.0-rc.2";
  assert.throws(() => buildBenchData(input), /Mismatched benchmark versions/);
});

for (const [name, change] of [
  ["malformed RC versions", ({ summary }) => (summary.versions.accesslint = "1.0.0-rc.x")],
  ["missing audits", ({ results }) => results.pop()],
  ["duplicate origins", ({ results }) => (results[0] = results[1])],
  ["mismatched ranks", ({ sample }) => sample[0].rank++],
  ["invalid provenance", (input) => (input.commit = "deadbeef")],
  ["mixed environments", ({ results }) => delete results[0].versions.ubuntu],
  ["evidence run", ({ summary }) => (summary.evidenceEnabled = true)],
  ["evidence shard", ({ results }) => (results[0].evidenceEnabled = true)],
  ["unsafe versions", ({ summary }) => (summary.versions.axe = "</script>")],
  ["unsafe rule IDs", ({ results }) => (results[0].criteriaDetail[0].axeRuleIds[0] = "</script>")],
  ["invalid timing", ({ results }) => (results[0].alTimeMs = -1)],
  ["incorrect aggregate", ({ summary }) => summary.axeStats.p95++],
  ["incorrect detection counts", ({ summary }) => summary.concordance[0].both++],
  ["missing criterion detail", ({ results }) => results[0].criteriaDetail.pop()],
]) {
  test("rejects " + name, () => {
    const input = fixture();
    change(input);
    assert.throws(() => buildBenchData(input), assert.AssertionError);
  });
}

test("verifies per-page ratios separately from the ratio of medians", () => {
  const input = fixture();
  const bundles = {
    axe: { bytes: 654000, gzipBytes: 182000 },
    al: { bytes: 171000, gzipBytes: 51000 },
  };
  for (const row of input.results) {
    Object.assign(row, { domElementCount: 250, bundles, axeIframes: false });
  }
  input.summary.performance = {
    medianSpeedup: 7.17,
    medianSavedMs: 9,
    fasterPages: 4,
    byDomSize: [{ min: 100, max: 499, pages: 4, medianSpeedup: 7.17 }],
    failures: { page: 0, axeOnly: 1, alOnly: 0, both: 0 },
    bundles,
  };
  const { summary } = buildBenchData(input);
  assert.deepEqual(summary.performance, input.summary.performance);
  assert.equal(summary.axeSpeedup, 8.1);
  input.summary.performance.medianSpeedup = 8.1;
  assert.throws(() => buildBenchData(input), /Incorrect paired performance/);
});

function asyncFixture() {
  const input = fixture();
  const bundles = {
    axe: { bytes: 654000, gzipBytes: 182000 },
    al: { bytes: 171000, gzipBytes: 51000 },
  };
  const timing = (elapsedMs, longestTaskMs, blockingMs, eventLoopDelayMs) => ({
    elapsedMs,
    longestTaskMs,
    blockingMs,
    eventLoopDelayMs,
  });
  const measurements = [
    [120, timing(40, 0, 0, 30), timing(10, 0, 0, 6)],
    [499, timing(100, 70, 20, 67), timing(20, 0, 0, 11)],
    [1000, timing(120, 85, 35, 82), timing(40, 0, 0, 14)],
    [2500, timing(220.5, 120, 70, 118), timing(55.125, 52, 2, 49)],
    [300, undefined, timing(150, 125, 75, 121)],
  ];
  for (const [i, row] of input.results.entries()) {
    const [domElementCount, axeTiming, alTiming] = measurements[i];
    Object.assign(row, {
      bundles,
      axeIframes: false,
      asyncProtocol: { budgetMs: 12, probeIntervalMs: 4 },
      domElementCount,
      axeTiming,
      alTiming,
      axeTimeMs: axeTiming?.elapsedMs ?? -1,
      alTimeMs: alTiming.elapsedMs,
    });
  }
  input.summary.axeStats = { mean: 120, median: 110, p95: 221, min: 40, max: 221 };
  input.summary.alStats = { mean: 31, median: 30, p95: 55, min: 10, max: 55 };
  input.summary.performance = {
    bundles,
    medianSpeedup: 4,
    medianSavedMs: 80,
    fasterPages: 4,
    failures: { page: 0, axeOnly: 1, alOnly: 0, both: 0 },
    asyncAudits: {
      budgetMs: 12,
      probeIntervalMs: 4,
      attemptedPages: 5,
      axe: {
        completedPages: 4,
        meanElapsedMs: 120.13,
        medianBlockingMs: 27.5,
        p95LongestTaskMs: 120,
        noLongTaskPages: 1,
        p95EventLoopDelayMs: 118,
      },
      al: {
        completedPages: 5,
        meanElapsedMs: 31.28,
        medianBlockingMs: 0,
        p95LongestTaskMs: 52,
        noLongTaskPages: 3,
        p95EventLoopDelayMs: 49,
      },
    },
    byDomSize: [
      {
        min: 100,
        max: 499,
        pages: 2,
        medianSpeedup: 4.5,
        axeMeanMs: 70,
        alMeanMs: 15,
        axeNoLongTaskPages: 1,
        alNoLongTaskPages: 2,
      },
      {
        min: 1000,
        max: 2999,
        pages: 2,
        medianSpeedup: 3.5,
        axeMeanMs: 170.25,
        alMeanMs: 47.56,
        axeNoLongTaskPages: 0,
        alNoLongTaskPages: 1,
      },
    ],
  };
  return input;
}

test("exports paired async timings by DOM size and counts all completed audits", () => {
  const input = asyncFixture();
  const { summary } = buildBenchData(input);
  assert.deepEqual(summary.performance, input.summary.performance);
  assert.deepEqual(summary.speedChart.values, [110, 30]);
});

test("recomputes async statistics from the raw audits before export", () => {
  for (const change of [
    (p) => p.asyncAudits.attemptedPages++,
    (p) => p.asyncAudits.al.completedPages--,
    (p) => p.asyncAudits.axe.meanElapsedMs++,
    (p) => p.asyncAudits.al.p95LongestTaskMs++,
    (p) => p.asyncAudits.axe.medianBlockingMs++,
    (p) => p.asyncAudits.al.p95EventLoopDelayMs++,
    (p) => p.byDomSize[0].alMeanMs++,
    (p) => p.byDomSize[1].axeNoLongTaskPages++,
    (p) => delete p.asyncAudits,
  ]) {
    const input = asyncFixture();
    change(input.summary.performance);
    assert.throws(() => buildBenchData(input), /Incorrect paired performance/);
  }
});
