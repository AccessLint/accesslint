import assert from "node:assert/strict";
import { test } from "node:test";
import { summarize } from "./summary.js";

function measurement(elapsedMs: number) {
  return {
    setupMs: 1,
    first: {
      elapsedMs,
      longestTaskMs: elapsedMs >= 50 ? elapsedMs : 0,
      eventLoopDelayMs: elapsedMs - 4,
      blockingMs: Math.max(0, elapsedMs - 50),
    },
    repeat: { elapsedMs: 10, blockingMs: 0, longestTaskMs: 0, eventLoopDelayMs: 6 },
  };
}

const pairs = [3, 8, 2, 9, 1, 10, 5, 6, 4, 7].map((ratio, i) => ({
  axeFirst: i % 2 === 0,
  axe: measurement(120),
  accesslint: measurement(120 / ratio),
}));

test("summarizes paired audit ratios and blocking separately for fresh and repeated audits", () => {
  const {
    axeSetupMs,
    audits: [first, repeat],
  } = summarize(pairs);
  assert.equal(axeSetupMs, 1);
  assert.equal(first.pairedRatio, 5.5);
  assert.deepEqual([first.lower, first.upper], [2, 9]);
  assert.equal(first.axeBlockingMs, 70);
  assert.equal(first.axeP95LongestTaskMs, 120);
  assert.equal(first.axeP95EventLoopDelayMs, 116);
  assert.equal(first.accesslintNoLongTaskPages, 8);
  assert.equal(repeat.axeNoLongTaskPages, 10);
  assert.equal(repeat.pairedRatio, 1);
  assert.equal(repeat.axeBlockingMs, 0);
});

test("requires ten balanced pairs and positive durations", () => {
  assert.throws(() => summarize(pairs.slice(0, 8)));
  assert.throws(() => summarize(pairs.map((p) => ({ ...p, axeFirst: true }))));
  assert.throws(() => summarize(pairs.map((p) => ({ ...p, accesslint: measurement(0) }))));
});
