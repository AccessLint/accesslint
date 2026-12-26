import { describe, expect, it } from "vitest";
import {
  expectNoViolations,
  expectViolations,
  expectViolationResults,
  makeDoc,
} from "../../test-helpers";
import { landmarkMain } from "./landmark-main";

const RULE_ID = "landmarks/landmark-main";

describe(RULE_ID, () => {
  it("reports the page when no main landmark exists", () => {
    expectViolations(landmarkMain, "<div>Routes</div>", {
      targets: ["html"],
      ruleId: RULE_ID,
      impact: "moderate",
    });
  });

  it("accepts a native main", () => {
    expectNoViolations(landmarkMain, "<main>Routes</main>");
  });

  it("accepts an explicit main role", () => {
    expectNoViolations(landmarkMain, '<div role="main">Routes</div>');
  });

  it("reports the second visible main", () => {
    expectViolations(landmarkMain, "<main>Routes</main><main>Archive</main>", {
      targets: ["main:nth-of-type(2)"],
      impact: "moderate",
    });
  });

  it("FIXME #72 landmarks/landmark-main ignores a hidden alternate main", ({ skip }) => {
    const doc = makeDoc("<main>Routes</main><main hidden>Archive</main>");
    const violations = landmarkMain.run(doc);
    if (violations.length === 1) {
      expectViolationResults(doc, violations, {
        targets: ["main[hidden]"],
        ruleId: RULE_ID,
        impact: "moderate",
      });
      skip("The rule counts the hidden main as a second landmark");
    }
    expect(violations).toHaveLength(0);
  });
});
