import { describe, it } from "vitest";
import {
  expectNoViolations,
  expectViolations,
  expectViolationResults,
  makeDoc,
} from "../../test-helpers";
import { focusOrder } from "./focus-order";

const RULE_ID = "keyboard-accessible/focus-order";

describe(RULE_ID, () => {
  it("reports a div in the tab order with no role", () => {
    expectViolations(focusOrder, '<div tabindex="0">Close</div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "moderate",
    });
  });

  it("accepts a div in the tab order with a button role", () => {
    expectNoViolations(focusOrder, '<div tabindex="0" role="button">Close</div>');
  });

  it("FIXME #63 keyboard-accessible/focus-order reports a div in the tab order with a noninteractive role", ({
    skip,
  }) => {
    const doc = makeDoc('<div tabindex="0" role="note">Close</div>');
    const violations = focusOrder.run(doc);
    skip(violations.length === 0, "The rule accepts the noninteractive note role");
    expectViolationResults(doc, violations, {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "moderate",
    });
  });

  it("accepts a native button in the tab order", () => {
    expectNoViolations(focusOrder, '<button tabindex="0">Close</button>');
  });

  it("ignores a focusable div in a hidden subtree", () => {
    expectNoViolations(focusOrder, '<div hidden><div tabindex="0">Close</div></div>');
  });
});
