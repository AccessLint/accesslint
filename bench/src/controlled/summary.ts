import assert from "node:assert/strict";

import type { AuditTiming } from "../measure-audit.js";
import { p95, summarizeResponsiveness } from "../web-bench/performance.js";

interface Measurement {
  setupMs: number;
  first: AuditTiming;
  repeat: AuditTiming;
}

export interface Pair {
  axeFirst: boolean;
  axe: Measurement;
  accesslint: Measurement;
}

export const repeats = 10;

function rounded(value: number) {
  return Number(value.toFixed(2));
}

function median(values: number[]) {
  const sorted = values.sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return rounded((sorted[middle - 1] + sorted[middle]) / 2);
}

export function summarize(pairs: Pair[]) {
  assert.equal(pairs.length, repeats);
  assert.equal(pairs.filter((pair) => pair.axeFirst).length, repeats / 2);
  const audits = (["first", "repeat"] as const).map((phase) => {
    const ratios = pairs
      .map(({ axe, accesslint }) => {
        assert.ok(axe[phase].elapsedMs > 0 && accesslint[phase].elapsedMs > 0);
        return axe[phase].elapsedMs / accesslint[phase].elapsedMs;
      })
      .sort((a, b) => a - b);
    const axe = pairs.map((pair) => pair.axe[phase]);
    const al = pairs.map((pair) => pair.accesslint[phase]);
    const axeStats = summarizeResponsiveness(axe);
    const alStats = summarizeResponsiveness(al);
    return {
      phase,
      axeMs: median(pairs.map((p) => p.axe[phase].elapsedMs)),
      accesslintMs: median(pairs.map((p) => p.accesslint[phase].elapsedMs)),
      axeP95Ms: rounded(p95(axe.map((t) => t.elapsedMs))),
      accesslintP95Ms: rounded(p95(al.map((t) => t.elapsedMs))),
      axeBlockingMs: axeStats.medianBlockingMs,
      accesslintBlockingMs: alStats.medianBlockingMs,
      axeP95LongestTaskMs: axeStats.p95LongestTaskMs,
      accesslintP95LongestTaskMs: alStats.p95LongestTaskMs,
      axeNoLongTaskPages: axeStats.noLongTaskPages,
      accesslintNoLongTaskPages: alStats.noLongTaskPages,
      axeP95EventLoopDelayMs: axeStats.p95EventLoopDelayMs,
      accesslintP95EventLoopDelayMs: alStats.p95EventLoopDelayMs,
      pairedRatio: median(ratios),
      lower: rounded(ratios[1]),
      upper: rounded(ratios[ratios.length - 2]),
    };
  });
  return {
    axeSetupMs: median(pairs.map((p) => p.axe.setupMs)),
    accesslintSetupMs: median(pairs.map((p) => p.accesslint.setupMs)),
    audits,
  };
}
