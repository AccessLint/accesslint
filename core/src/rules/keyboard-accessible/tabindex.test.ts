import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { tabindex } from "./tabindex";

const RULE_ID = "keyboard-accessible/tabindex";

describe(RULE_ID, () => {
  it("reports a positive tabindex and suggests restoring natural tab order", () => {
    const [violation] = expectViolations(tabindex, '<button tabindex="1">Save</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toEqual({ type: "set-attribute", attribute: "tabindex", value: "0" });
  });

  it("accepts tabindex zero", () => {
    expectNoViolations(tabindex, '<button tabindex="0">Save</button>');
  });

  it("accepts a negative tabindex", () => {
    expectNoViolations(tabindex, '<button tabindex="-1">Save</button>');
  });
});
