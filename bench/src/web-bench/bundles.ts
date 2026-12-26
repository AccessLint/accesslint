import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

const axeDirectory = process.env.BENCH_AXE_DIR || "node_modules/axe-core";
export const AXE_PATH = resolve(axeDirectory, "axe.min.js");
export const AL_PATH = resolve("node_modules/@accesslint/core/dist/index.iife.js");
export const axeVersion: string = JSON.parse(
  readFileSync(resolve(axeDirectory, "package.json"), "utf8"),
).version;

function measure(path: string) {
  const source = readFileSync(path);
  return { bytes: source.length, gzipBytes: gzipSync(source, { level: 9 }).length };
}

export function measureBundles() {
  return { axe: measure(AXE_PATH), al: measure(AL_PATH) };
}
