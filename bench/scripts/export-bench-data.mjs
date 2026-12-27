import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { buildBenchData } from "./bench-data.mjs";

const read = (file) => readFileSync("results/" + file, "utf8");
const data = buildBenchData({
  results: read("web-bench.jsonl")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line)),
  summary: JSON.parse(read("summary.json")),
  sample: JSON.parse(read("sample.json")),
  runId: process.env.GITHUB_RUN_ID,
  commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
});
assert.ok(data.summary.performance?.asyncAudits, "Expected paired async audit measurements");
data.summary.runAttempt = Number(process.env.GITHUB_RUN_ATTEMPT);
assert.ok(Number.isSafeInteger(data.summary.runAttempt) && data.summary.runAttempt > 0);
writeFileSync("results/bench-data.json", JSON.stringify(data, null, 2) + "\n");
