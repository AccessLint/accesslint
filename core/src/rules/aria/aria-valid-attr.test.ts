import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaValidAttr } from "./aria-valid-attr";

const RULE_ID = "aria/aria-valid-attr";

describe(RULE_ID, () => {
  it("reports a misspelled ARIA attribute and identifies it for removal", () => {
    const [violation] = expectViolations(ariaValidAttr, '<button aria-labl="Close">X</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "critical",
      messageMatches: /aria-labl/,
    });
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "aria-labl" });
  });

  it("accepts the corrected attribute name", () => {
    expectNoViolations(ariaValidAttr, '<button aria-label="Close">X</button>');
  });
});
