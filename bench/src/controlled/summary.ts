import assert from "node:assert/strict";

interface Audit {
  elapsedMs: number;
  blockingMs: number;
}

interface Measurement {
  setupMs: number;
  first: Audit;
  repeat: Audit;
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
    return {
      phase,
      axeMs: median(pairs.map((p) => p.axe[phase].elapsedMs)),
      accesslintMs: median(pairs.map((p) => p.accesslint[phase].elapsedMs)),
      axeBlockingMs: median(pairs.map((p) => p.axe[phase].blockingMs)),
      accesslintBlockingMs: median(pairs.map((p) => p.accesslint[phase].blockingMs)),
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
