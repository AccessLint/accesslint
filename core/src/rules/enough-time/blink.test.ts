import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { blink } from "./blink";

const RULE_ID = "enough-time/blink";

describe(RULE_ID, () => {
  it("reports the blink element for removal", () => {
    const [violation] = expectViolations(blink, "<blink>Attention!</blink>", {
      targets: ["blink"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toEqual({ type: "remove-element" });
  });

  it("accepts the same text in a paragraph", () => {
    expectNoViolations(blink, "<p>Attention!</p>");
  });

  it("ignores a blink element with aria-hidden", () => {
    expectNoViolations(blink, '<blink aria-hidden="true">Attention!</blink>');
  });
});
