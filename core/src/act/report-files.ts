import { createHash } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { EarlReport } from "./earl-report";

export const fixtureDirectory = resolve(import.meta.dirname, "../../act-fixtures");

const reportFile = "earl-report-browser.json";
const checksumFile = "earl-report-browser.sha256";

function inputDigest(directory: string) {
  const inputs = [
    resolve(directory, "act-testcases.json"),
    resolve(directory, "../dist/index.iife.js"),
    resolve(import.meta.dirname, "../../playwright.config.ts"),
    resolve(import.meta.dirname, "../integration/browser-helpers.ts"),
    resolve(import.meta.dirname, "act-browser.spec.ts"),
    resolve(import.meta.dirname, "browser-earl-reporter.ts"),
    resolve(import.meta.dirname, "earl-report.ts"),
    resolve(import.meta.dirname, "fixture-exclusions.ts"),
  ];
  const hash = createHash("sha256");
  for (const path of inputs) hash.update(readFileSync(path)).update("\0");
  return hash.digest("hex");
}

function checksum(inputs: string, report: string) {
  return createHash("sha256").update(inputs).update(report).digest("hex");
}

export function beginReport(directory: string) {
  rmSync(resolve(directory, checksumFile), { force: true });
  rmSync(resolve(directory, reportFile), { force: true });
  return inputDigest(directory);
}

export function writeReport(directory: string, inputs: string, report: EarlReport) {
  if (inputs !== inputDigest(directory)) throw new Error("ACT inputs changed during the run");
  if (!report.assertedThat.length) throw new Error("No ACT outcomes recorded");
  const json = JSON.stringify(report, null, 2) + "\n";
  const path = resolve(directory, reportFile);
  writeFileSync(path, json);
  writeFileSync(resolve(directory, checksumFile), checksum(inputs, json) + "\n");
  return path;
}

export function readReport(directory: string): EarlReport {
  const json = readFileSync(resolve(directory, reportFile), "utf8");
  const digest = readFileSync(resolve(directory, checksumFile), "utf8").trim();
  if (digest !== checksum(inputDigest(directory), json)) {
    throw new Error(
      "Stale ACT report. The EARL file, fixtures, bundle or browser test code changed.",
    );
  }
  return JSON.parse(json);
}
