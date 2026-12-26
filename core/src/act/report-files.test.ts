import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { version } from "../metadata";
import { generateEarlReport } from "./earl-report";
import { beginReport, readReport, writeReport } from "./report-files";

describe("ACT report freshness", () => {
  let directory: string;
  let bundle: string;
  const report = generateEarlReport(
    [
      {
        coreRuleId: "aria/aria-roles",
        actRuleId: "674b10",
        source:
          "https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/674b10/4b0aaf07c6e9fb6ea3495dd9cecf55d47b9539b8.html",
        actual: "failed",
      },
    ],
    version,
  );

  beforeEach(() => {
    const root = mkdtempSync(join(tmpdir(), "accesslint-earl-"));
    directory = join(root, "act-fixtures");
    mkdirSync(directory);
    mkdirSync(join(root, "dist"));
    bundle = join(root, "dist/index.iife.js");
    writeFileSync(bundle, "bundle");
    writeFileSync(join(directory, "act-testcases.json"), "[{}]");
    return () => rmSync(root, { recursive: true, force: true });
  });

  it("invalidates a previously valid report even if the next run has no outcomes", () => {
    writeReport(directory, beginReport(directory), report);
    expect(readReport(directory)).toEqual(report);

    const inputs = beginReport(directory);
    expect(() => writeReport(directory, inputs, generateEarlReport([], version))).toThrow(
      "No ACT outcomes",
    );
    expect(() => readReport(directory)).toThrow();
  });

  it("rejects a report after the bundle changes", () => {
    writeReport(directory, beginReport(directory), report);
    writeFileSync(bundle, "rebuilt bundle");
    expect(() => readReport(directory)).toThrow("Stale ACT report");
  });
});
