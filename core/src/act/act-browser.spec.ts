import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { FixtureEntry } from "./earl-report";
import { exclusionReason } from "./fixture-exclusions";
import { iifeExists, runRuleByActId, type RuleActResult } from "../integration/browser-helpers";

const FIXTURE_PATH = resolve(import.meta.dirname, "../../act-fixtures/act-testcases.json");

if (!iifeExists) throw new Error("IIFE bundle missing. Run bun run build first.");
const fixtures: FixtureEntry[] = JSON.parse(readFileSync(FIXTURE_PATH, "utf8"));
if (!Array.isArray(fixtures) || !fixtures.length) throw new Error("No ACT fixtures to evaluate");

function documentType(source: string) {
  if (source.endsWith(".svg")) return "image/svg+xml";
  if (source.endsWith(".xml")) return "application/xml";
  return "text/html";
}

// Deduplicate by (testcaseId, coreRuleId). A single testcase may appear
// multiple times (one ACT rule → multiple core rules, or multiple ACT
// rules → same core rule); we want exactly one test per (testcase, core rule).
const seen = new Set<string>();
for (const fixture of fixtures) {
  const key = `${fixture.actRuleId}/${fixture.testcaseId}/${fixture.coreRuleId}`;
  if (seen.has(key)) throw new Error(`Duplicate ACT fixture ${key}`);
  seen.add(key);
}

// Group by the fixture's coreRuleId
const byRule = new Map<string, FixtureEntry[]>();
for (const entry of fixtures) {
  const list = byRule.get(entry.coreRuleId) ?? [];
  list.push(entry);
  byRule.set(entry.coreRuleId, list);
}

for (const [coreRuleId, entries] of byRule) {
  const actRuleIds = [...new Set(entries.map((e) => e.actRuleId))].join(",");
  test.describe(`${coreRuleId} (ACT ${actRuleIds})`, () => {
    for (const entry of entries) {
      const testName = `[${entry.expected}] ${entry.testcaseTitle} (${entry.actRuleId}/${entry.testcaseId.slice(0, 8)})`;
      const annotations = [
        { type: "expected", description: entry.expected },
        { type: "actRuleId", description: entry.actRuleId },
        { type: "coreRuleId", description: coreRuleId },
        { type: "testcaseId", description: entry.testcaseId },
        { type: "source", description: entry.source },
      ];

      // Skip tests that depend on external stylesheets or Shadow DOM
      const exclusion = exclusionReason(entry.html);
      if (exclusion) {
        annotations.push({ type: "exclusion", description: exclusion });
        test.skip(testName, { annotation: annotations }, async () => {});
        continue;
      }

      test(testName, { annotation: annotations }, async ({ page }) => {
        const result: RuleActResult = await runRuleByActId(
          page,
          entry.actRuleId,
          entry.html,
          documentType(entry.source),
        );
        const hasViolations = result.violations.length > 0;

        test.info().annotations.push({
          type: "actual",
          description: hasViolations ? "failed" : result.inapplicable ? "inapplicable" : "passed",
        });

        if (entry.expected === "failed") {
          expect(
            hasViolations,
            `Expected violations for "${entry.testcaseTitle}" but got none`,
          ).toBe(true);
        } else {
          expect(
            hasViolations,
            `Expected no violations for "${entry.testcaseTitle}" but got ${result.violations.length}`,
          ).toBe(false);
        }
      });
    }
  });
}
