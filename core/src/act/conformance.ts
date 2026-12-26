import { version } from "../metadata";
import {
  actRuleUrl,
  isCorrectOutcome,
  type EarlReport,
  type FixtureEntry,
  type FixtureOutcome,
} from "./earl-report";
import { exclusionReason } from "./fixture-exclusions";

const THRESHOLD = 0.8;

interface RuleStats {
  actIds: Set<string>;
  passed: number;
  failed: number;
  exchanged: number;
  expectedFailures: number;
  evaluatedFailures: number;
  stylesheets: number;
  shadowDom: number;
}

function key(coreRuleId: string, requirement: string, source: string) {
  return JSON.stringify([coreRuleId, requirement, source]);
}

function observedOutcome(outcome: string): FixtureOutcome["actual"] {
  switch (outcome) {
    case "earl:passed":
      return "passed";
    case "earl:inapplicable":
      return "inapplicable";
    case "earl:failed":
      return "failed";
    case "earl:cantTell":
      return "cantTell";
    default:
      throw new Error(`Invalid EARL outcome ${outcome}`);
  }
}

export function evaluateConformance(fixtures: FixtureEntry[], report: EarlReport) {
  if (!fixtures.length) throw new Error("No ACT fixtures");
  if (report?.name !== "@accesslint/core" || report.release?.revision !== version) {
    throw new Error(`Expected an EARL report for @accesslint/core ${version}`);
  }
  if (!Array.isArray(report.assertedThat) || !report.assertedThat.length) {
    throw new Error("No EARL assertions");
  }

  // Build a lookup from (coreRuleId, testcaseId) to expected outcome.
  // Keying by testcaseId alone collapses cross-rule conflicts — e.g. the
  // same 18pt #000/#666 fixture passes afw4f7 (AA contrast) but fails
  // 09o5cg (AAA contrast), and the second entry would overwrite the first,
  // scoring correct assertions against the wrong expected.
  const expected = new Map<string, FixtureEntry>();
  for (const fixture of fixtures) {
    const id = key(fixture.coreRuleId, actRuleUrl(fixture.actRuleId), fixture.source);
    if (expected.has(id)) throw new Error(`Duplicate ACT fixture ${id}`);
    expected.set(id, fixture);
  }

  // Aggregate per core-rule stats from flat assertedThat array
  const seen = new Set<string>();
  const ruleStats = new Map<string, RuleStats>();
  for (const assertion of report.assertedThat) {
    const requirements = assertion?.test?.isPartOf;
    if (
      assertion?.["@type"] !== "Assertion" ||
      assertion.mode !== "earl:automatic" ||
      assertion.subject?.["@type"] !== "TestSubject" ||
      assertion.test?.["@type"] !== "TestCase" ||
      !Array.isArray(requirements) ||
      requirements.length !== 1 ||
      requirements[0]?.["@type"] !== "TestRequirement" ||
      assertion.result?.["@type"] !== "TestResult"
    ) {
      throw new Error("Malformed EARL assertion");
    }
    // Use the core rule ID (stored as test.title) as the aggregation key
    const coreRuleId = assertion.test.title;
    const id = key(coreRuleId, requirements[0].title, assertion.subject.source);
    const fixture = expected.get(id);
    if (!fixture) throw new Error(`Unexpected EARL assertion ${id}`);
    if (seen.has(id)) throw new Error(`Duplicate EARL assertion ${id}`);
    seen.add(id);

    const actual = observedOutcome(assertion.result.outcome);
    const stats = ruleStats.get(coreRuleId) ?? {
      actIds: new Set<string>(),
      passed: 0,
      failed: 0,
      exchanged: 0,
      expectedFailures: 0,
      evaluatedFailures: 0,
      stylesheets: 0,
      shadowDom: 0,
    };
    ruleStats.set(coreRuleId, stats);
    // Track ACT rule IDs for display
    stats.actIds.add(fixture.actRuleId);
    if (fixture.expected === "failed") stats.expectedFailures++;

    // For rate calculation, exclude cantTell assertions
    if (actual === "cantTell") {
      const reason = exclusionReason(fixture.html);
      if (!reason || reason !== assertion.result.info) {
        throw new Error(
          `Unexpected cantTell (${assertion.result.info ?? "unknown reason"}) for ${id}`,
        );
      }
      if (reason === "external stylesheet") stats.stylesheets++;
      else stats.shadowDom++;
      continue;
    }
    if (fixture.expected === "failed") stats.evaluatedFailures++;
    if (isCorrectOutcome(fixture.expected, actual)) {
      stats.passed++;
      if (fixture.expected !== actual) stats.exchanged++;
    } else {
      stats.failed++;
    }
  }

  if (seen.size !== expected.size) {
    const missing = [...expected.keys()].filter((id) => !seen.has(id));
    throw new Error(`Missing ${missing.length} EARL assertions, starting with ${missing[0]}`);
  }

  return [...ruleStats]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([coreRuleId, stats]) => {
      const evaluated = stats.passed + stats.failed;
      if (!evaluated) throw new Error(`No evaluated ACT cases for ${coreRuleId}`);
      const rate = stats.passed / evaluated;
      return { coreRuleId, ...stats, evaluated, rate, meetsThreshold: rate >= THRESHOLD };
    });
}
