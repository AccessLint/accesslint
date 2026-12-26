import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";
import { generateEarlReport, isCorrectOutcome, type FixtureOutcome } from "./earl-report";
import { beginReport, fixtureDirectory, writeReport } from "./report-files";
import { version } from "../metadata";

/**
 * Playwright reporter that generates a W3C EARL report from browser ACT tests.
 *
 * Each ACT test carries testInfo annotations ({ type, description }) for
 * expected / actRuleId / coreRuleId / testcaseId.
 */
function readAnnotation(
  annotations: readonly { type: string; description?: string }[],
  type: string,
): string | undefined {
  return annotations.find((a) => a.type === type)?.description;
}

type Attempt = Pick<TestResult, "annotations" | "status"> & Partial<Pick<TestResult, "errors">>;

export function finalOutcome(
  test: Pick<TestCase, "annotations"> & { results: Attempt[] },
): FixtureOutcome {
  const actRuleId = readAnnotation(test.annotations, "actRuleId");
  const coreRuleId = readAnnotation(test.annotations, "coreRuleId");
  const source = readAnnotation(test.annotations, "source");
  if (!actRuleId || !coreRuleId || !source) throw new Error("Missing ACT test identity");
  const identity = { actRuleId, coreRuleId, source };
  const result = test.results.at(-1);
  if (!result) return { ...identity, actual: "cantTell", info: "not run" };
  const status = result.status; // "passed" | "failed" | "timedOut" | "skipped" | "interrupted"

  // Skipped tests (external stylesheets, Shadow DOM) can't be evaluated —
  // record as cantTell so the EARL report reflects total coverage.
  if (status === "skipped" || status === "timedOut" || status === "interrupted") {
    const exclusion = status === "skipped" && readAnnotation(test.annotations, "exclusion");
    return { ...identity, actual: "cantTell", info: exclusion || status };
  }

  // The tool distinguishes "inapplicable" via the applicable() guard on each
  // rule. When the test runner detects inapplicability it pushes an annotation.
  const actual = readAnnotation(result.annotations, "actual");
  if (actual === "passed" || actual === "failed" || actual === "inapplicable") {
    const expected = readAnnotation(test.annotations, "expected");
    if (expected !== "passed" && expected !== "failed" && expected !== "inapplicable") {
      throw new Error(`Missing ACT expectation for ${source}`);
    }
    if (
      status === "failed" &&
      (isCorrectOutcome(expected, actual) || (result.errors?.length ?? 0) > 1)
    ) {
      return { ...identity, actual: "cantTell", info: "runtime failure after observation" };
    }
    return { ...identity, actual };
  }
  return { ...identity, actual: "cantTell", info: `${status} without an observation` };
}

export default class BrowserEarlReporter implements Reporter {
  private tests: TestCase[] = [];
  private inputs?: string;
  private runError = false;

  onError(): void {
    this.runError = true;
  }

  onBegin(_config: FullConfig, suite: Suite): void {
    this.inputs = beginReport(fixtureDirectory);
    this.tests = suite.allTests();
  }

  async onEnd(result: FullResult) {
    if (
      this.runError ||
      !this.inputs ||
      result.status === "interrupted" ||
      result.status === "timedout"
    ) {
      return { status: "failed" as const };
    }
    try {
      const report = generateEarlReport(this.tests.map(finalOutcome), version);
      const path = writeReport(fixtureDirectory, this.inputs, report);
      console.log(`\nBrowser EARL report written to ${path}\n`);
    } catch (error) {
      console.error(error);
      return { status: "failed" as const };
    }
  }
}
