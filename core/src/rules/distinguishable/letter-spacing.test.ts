import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { letterSpacing } from "./letter-spacing";

const RULE_ID = "distinguishable/letter-spacing";

describe(RULE_ID, () => {
  it("reports letter spacing below 0.12em enforced with !important", () => {
    expectViolations(letterSpacing, '<p style="letter-spacing: 0.11em !important">Read more</p>', {
      targets: ["p"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts letter spacing at 0.12em with !important", () => {
    expectNoViolations(letterSpacing, '<p style="letter-spacing: 0.12em !important">Read more</p>');
  });

  it("accepts tighter letter spacing without !important", () => {
    expectNoViolations(letterSpacing, '<p style="letter-spacing: 0.11em">Read more</p>');
  });

  it("accepts inherited letter spacing with !important", () => {
    expectNoViolations(
      letterSpacing,
      '<p style="letter-spacing: inherit !important">Read more</p>',
    );
  });

  it("reports normal letter spacing enforced with !important", () => {
    expectViolations(letterSpacing, '<p style="letter-spacing: normal !important">Read more</p>', {
      targets: ["p"],
    });
  });

  it("ignores tight letter spacing on an aria-hidden element", () => {
    expectNoViolations(
      letterSpacing,
      '<p aria-hidden="true" style="letter-spacing: 0.11em !important">Read more</p>',
    );
  });
});
