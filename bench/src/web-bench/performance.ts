import assert from "node:assert/strict";
import type { AuditTiming } from "../measure-audit.js";
import type { SiteResult } from "./types.js";

export const asyncProtocol = { budgetMs: 12, probeIntervalMs: 4 } as const;

export function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function p95(values: number[]) {
  return values.slice().sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
}

function meanTime(times: number[]) {
  return Number((times.reduce((sum, t) => sum + t, 0) / times.length).toFixed(2));
}

export function summarizeResponsiveness(timings: AuditTiming[]) {
  const round = (ms: number) => Number(ms.toFixed(2));
  return {
    meanElapsedMs: meanTime(timings.map((t) => t.elapsedMs)),
    medianBlockingMs: round(median(timings.map((t) => t.blockingMs))),
    p95LongestTaskMs: round(p95(timings.map((t) => t.longestTaskMs))),
    noLongTaskPages: timings.filter((t) => t.longestTaskMs === 0).length,
    p95EventLoopDelayMs: round(p95(timings.map((t) => t.eventLoopDelayMs))),
  };
}

function checkedTiming(timing: AuditTiming | undefined, elapsed: number) {
  assert.ok(timing, "Missing async timing");
  const { elapsedMs, blockingMs, longestTaskMs, eventLoopDelayMs } = timing;
  assert.equal(elapsedMs, elapsed, "Mismatched elapsed time");
  for (const time of [blockingMs, longestTaskMs, eventLoopDelayMs]) {
    assert.ok(Number.isFinite(time) && time >= 0 && time <= elapsedMs, "Invalid async timing");
  }
  assert.ok(longestTaskMs === 0 || longestTaskMs >= 50, "Invalid long task");
  assert.ok(longestTaskMs > 0 || blockingMs === 0);
  assert.ok(blockingMs >= longestTaskMs - 50 && blockingMs <= Math.max(0, elapsedMs - 50));
  return timing;
}

function summarizeAsyncAudits(results: SiteResult[], pairs: SiteResult[]) {
  const attempted = results.filter((r) => r.status === "ok");
  const axe = pairs.map((r) => checkedTiming(r.axeTiming, r.axeTimeMs));
  const al = pairs.map((r) => checkedTiming(r.alTiming, r.alTimeMs));
  return {
    ...asyncProtocol,
    attemptedPages: attempted.length,
    axe: {
      completedPages: attempted.filter((r) => r.axeStatus === "ok").length,
      ...summarizeResponsiveness(axe),
    },
    al: {
      completedPages: attempted.filter((r) => r.alStatus === "ok").length,
      ...summarizeResponsiveness(al),
    },
  };
}

function medianSpeedup(pairs: SiteResult[]) {
  const ratio = median(pairs.map(({ axeTimeMs, alTimeMs }) => axeTimeMs / alTimeMs));
  return Number(ratio.toFixed(2));
}

function groupBySize(pairs: SiteResult[]) {
  const thresholds = [0, 100, 500, 1000, 3000, 10000];
  return thresholds.flatMap((min, index) => {
    const end = thresholds[index + 1] ?? Infinity;
    const group = pairs.filter(
      ({ domElementCount }) => domElementCount >= min && domElementCount < end,
    );
    if (!group.length) return [];
    const max = end === Infinity ? null : end - 1;
    return [
      {
        min,
        max,
        pages: group.length,
        medianSpeedup: medianSpeedup(group),
        ...(group[0].asyncProtocol && {
          axeMeanMs: meanTime(group.map((r) => r.axeTimeMs)),
          alMeanMs: meanTime(group.map((r) => r.alTimeMs)),
          axeNoLongTaskPages: group.filter((r) => r.axeTiming?.longestTaskMs === 0).length,
          alNoLongTaskPages: group.filter((r) => r.alTiming?.longestTaskMs === 0).length,
        }),
      },
    ];
  });
}

export function summarizePerformance(results: SiteResult[], pairs: SiteResult[]) {
  const bundles = results[0].bundles;
  const asyncRun = results.some((r) => r.asyncProtocol || r.axeTiming || r.alTiming);
  if (asyncRun) {
    for (const result of results) {
      assert.deepEqual(result.asyncProtocol, asyncProtocol, "Inconsistent async audit protocol");
    }
  }
  if (!asyncRun && results.every((r) => r.bundles === undefined && r.axeIframes === undefined))
    return undefined;
  assert.ok(bundles, "Missing browser bundle sizes");
  for (const { bytes, gzipBytes } of [bundles.axe, bundles.al]) {
    assert.ok(
      Number.isSafeInteger(bytes) &&
        Number.isSafeInteger(gzipBytes) &&
        bytes >= gzipBytes &&
        gzipBytes > 0,
    );
  }
  const failures = { page: 0, axeOnly: 0, alOnly: 0, both: 0 };
  for (const result of results) {
    assert.deepEqual(result.bundles, bundles, "Mismatched browser bundles");
    assert.equal(result.axeIframes, false, "Expected top-level audits");
    if (result.status === "error") failures.page++;
    else if (result.axeStatus === "error" && result.alStatus === "error") failures.both++;
    else if (result.axeStatus === "error") failures.axeOnly++;
    else if (result.alStatus === "error") failures.alOnly++;
    else {
      assert.ok(Number.isSafeInteger(result.domElementCount) && result.domElementCount >= 0);
      for (const time of [result.axeTimeMs, result.alTimeMs]) {
        assert.ok(Number.isFinite(time) && time > 0, "Invalid paired audit duration");
      }
    }
  }
  return {
    ...(asyncRun && { asyncAudits: summarizeAsyncAudits(results, pairs) }),
    medianSpeedup: medianSpeedup(pairs),
    medianSavedMs: Math.round(median(pairs.map((r) => r.axeTimeMs - r.alTimeMs))),
    fasterPages: pairs.filter((r) => r.alTimeMs < r.axeTimeMs).length,
    byDomSize: groupBySize(pairs),
    failures,
    bundles,
  };
}
