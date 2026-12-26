import { afterEach, describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { colorContrastEnhanced } from "./color-contrast-enhanced";
import { clearColorCaches } from "../utils/color";

const RULE_ID = "distinguishable/color-contrast-enhanced";

describe(RULE_ID, () => {
  afterEach(clearColorCaches);

  it("reports normal text that meets AA but falls below the 7:1 AAA threshold", () => {
    // rgb(100,100,100) on white ≈ 5.32:1 — passes AA (4.5:1) but fails AAA (7:1)
    const [violation] = expectViolations(
      colorContrastEnhanced,
      '<p style="color: #646464; background-color: white; font-size: 19px">Read more</p>',
      { targets: ["p"], ruleId: RULE_ID, impact: "serious", contextMatches: /5\.92:1/ },
    );
    expect(violation.context).toContain("7:1");
    expect(violation.fix).toMatchObject({ type: "suggest" });
  });

  it("accepts the same normal text with a darker foreground", () => {
    expectNoViolations(
      colorContrastEnhanced,
      '<p style="color: black; background-color: white; font-size: 19px">Read more</p>',
    );
  });

  it("accepts the same gray when the text is large", () => {
    // Large text (>=24px) requires 4.5:1 at AAA
    // rgb(100,100,100) on white ≈ 5.32:1 — passes 4.5:1 for large text at AAA
    expectNoViolations(
      colorContrastEnhanced,
      '<p style="color: #646464; background-color: white; font-size: 24px">Read more</p>',
    );
  });

  it("reports large text that meets AA but falls below 4.5:1 at AAA", () => {
    const [violation] = expectViolations(
      colorContrastEnhanced,
      '<p style="color: #777; background-color: white; font-size: 24px">Read more</p>',
      { targets: ["p"], contextMatches: /4\.48:1/ },
    );
    expect(violation.context).toContain("4.5:1");
  });
});
