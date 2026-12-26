import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { ACT_TO_CORE_RULES } from "./act-mapping";
import type { FixtureEntry } from "./earl-report";

interface ActTestCase {
  ruleId: string;
  ruleName: string;
  testcaseId: string;
  testcaseTitle: string;
  expected: FixtureEntry["expected"];
  url: string;
  approved?: boolean;
}

function readInput(path: string): string {
  if (!existsSync(path)) {
    throw new Error(`Missing ${path}. Run scripts/download-act-fixtures.sh first.`);
  }
  const content = readFileSync(path, "utf8");
  if (!content.trim()) throw new Error(`Empty ACT input ${path}`);
  return content;
}

export function readMappedFixtures(directory: string) {
  const indexPath = resolve(directory, "testcases-index.json");
  const input = readInput(indexPath);
  let index: { testcases: ActTestCase[] };
  try {
    index = JSON.parse(input);
  } catch (cause) {
    throw new Error(`Invalid JSON in ${indexPath}`, { cause });
  }
  if (!Array.isArray(index?.testcases)) throw new Error(`Missing testcases array in ${indexPath}`);

  const fixtures: FixtureEntry[] = [];
  const seen = new Set<string>();
  let approved = 0;
  let mapped = 0;
  for (const tc of index.testcases) {
    if (
      !tc ||
      typeof tc !== "object" ||
      (tc.approved !== undefined && typeof tc.approved !== "boolean")
    ) {
      throw new Error(`Invalid ACT testcase or approval flag in ${indexPath}`);
    }
    if (!tc.approved) continue;
    approved++;
    if (typeof tc.ruleId !== "string" || !/^[a-z0-9]{6}$/.test(tc.ruleId)) {
      throw new Error(`Invalid ACT rule ID ${tc.ruleId} in ${indexPath}`);
    }
    const rules = ACT_TO_CORE_RULES[tc.ruleId];
    if (!rules) continue;
    mapped++;
    if (typeof tc.testcaseId !== "string" || !/^[a-f0-9]{40}$/.test(tc.testcaseId)) {
      throw new Error(`Invalid ACT testcase ID ${tc.testcaseId} for ${tc.ruleId}`);
    }
    const key = `${tc.ruleId}/${tc.testcaseId}`;
    if (!["passed", "failed", "inapplicable"].includes(tc.expected)) {
      throw new Error(`Invalid expected outcome ${tc.expected} for ${key}`);
    }
    if (
      typeof tc.ruleName !== "string" ||
      !tc.ruleName.trim() ||
      typeof tc.testcaseTitle !== "string" ||
      !tc.testcaseTitle.trim()
    ) {
      throw new Error(`Missing ACT rule name or testcase title for ${key}`);
    }
    const source = `https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/${key}`;
    if (!["html", "svg", "xml"].some((extension) => tc.url === `${source}.${extension}`)) {
      throw new Error(`Invalid ACT source URL ${tc.url} for ${key}`);
    }

    const html = readInput(resolve(directory, "html", `${tc.testcaseId}.html`));
    // Emit one fixture entry per (testcase, core rule). An ACT rule can
    // map to multiple core rules, and each should be tested independently.
    for (const coreRuleId of rules) {
      const fixtureKey = `${key}/${coreRuleId}`;
      if (seen.has(fixtureKey)) throw new Error(`Duplicate ACT fixture ${fixtureKey}`);
      seen.add(fixtureKey);
      fixtures.push({
        testcaseId: tc.testcaseId,
        testcaseTitle: tc.testcaseTitle,
        actRuleId: tc.ruleId,
        actRuleName: tc.ruleName,
        coreRuleId,
        expected: tc.expected,
        source: tc.url,
        html,
      });
    }
  }
  if (!fixtures.length) throw new Error(`No approved mapped ACT cases in ${indexPath}`);
  return { fixtures, approved, mapped };
}

export function readVerifiedFixtures(directory: string) {
  const inputs = readMappedFixtures(directory);
  const manifest = JSON.parse(readInput(resolve(directory, "act-testcases.json")));
  if (!isDeepStrictEqual(manifest, inputs.fixtures)) {
    throw new Error("ACT manifest does not match the approved index, mappings and fixture files");
  }
  return inputs;
}
