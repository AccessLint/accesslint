import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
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

  it("ignores a hidden alternate main", () => {
    expectNoViolations(landmarkMain, "<main>Routes</main><main hidden>Archive</main>");
  });

  it("reports the page when the only main is hidden by an ancestor", () => {
    expectViolations(landmarkMain, '<div aria-hidden="true"><main>Archive</main></div>', {
      targets: ["html"],
      impact: "moderate",
    });
  });
});
