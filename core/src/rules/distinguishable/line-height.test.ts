import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { lineHeight } from "./line-height";

const RULE_ID = "distinguishable/line-height";

describe(RULE_ID, () => {
  it("reports a line height below 1.5 enforced with !important", () => {
    expectViolations(
      lineHeight,
      '<p style="width:100px; line-height: 1.49 !important">Trains leave the station every hour.</p>',
      {
        targets: ["p"],
        ruleId: RULE_ID,
        impact: "serious",
      },
    );
  });

  it("accepts a line height of 1.5 with !important", () => {
    expectNoViolations(
      lineHeight,
      '<p style="width:100px; line-height: 1.5 !important">Trains leave the station every hour.</p>',
    );
  });

  it("accepts a tighter line height without !important", () => {
    expectNoViolations(
      lineHeight,
      '<p style="width:100px; line-height: 1.49">Trains leave the station every hour.</p>',
    );
  });

  it("reports a line height below 150% enforced with !important", () => {
    expectViolations(
      lineHeight,
      '<p style="width:100px; line-height: 149% !important">Trains leave the station every hour.</p>',
      {
        targets: ["p"],
      },
    );
  });

  it("accepts a line height of 150% with !important", () => {
    expectNoViolations(
      lineHeight,
      '<p style="width:100px; line-height: 150% !important">Trains leave the station every hour.</p>',
    );
  });

  it("ignores an unused custom property named --line-height", () => {
    expectNoViolations(
      lineHeight,
      '<p style="width:100px; --line-height: 1 !important">Trains leave the station every hour.</p>',
    );
  });
});
