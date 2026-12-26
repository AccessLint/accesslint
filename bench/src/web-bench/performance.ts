import assert from "node:assert/strict";
import type { SiteResult } from "./types.js";

export function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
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
    return [{ min, max, pages: group.length, medianSpeedup: medianSpeedup(group) }];
  });
}

export function summarizePerformance(results: SiteResult[], pairs: SiteResult[]) {
  const bundles = results[0].bundles;
  if (results.every((r) => r.bundles === undefined && r.axeIframes === undefined)) return undefined;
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
    medianSpeedup: medianSpeedup(pairs),
    medianSavedMs: Math.round(median(pairs.map((r) => r.axeTimeMs - r.alTimeMs))),
    fasterPages: pairs.filter((r) => r.alTimeMs < r.axeTimeMs).length,
    byDomSize: groupBySize(pairs),
    failures,
    bundles,
  };
}
