import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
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

  it("reports a div in the tab order with a noninteractive role", () => {
    expectViolations(focusOrder, '<div tabindex="0" role="note">Close</div>', {
      targets: ["div"],
      impact: "moderate",
    });
  });

  it("accepts the interactive fallback after an unrecognized role", () => {
    expectNoViolations(focusOrder, '<div tabindex="0" role="unknown button">Close</div>');
  });

  it("accepts a composite widget in the tab order", () => {
    expectNoViolations(
      focusOrder,
      '<div tabindex="0" role="tree" aria-label="Folders"><div role="treeitem">Inbox</div></div>',
    );
  });

  it("accepts a native button in the tab order", () => {
    expectNoViolations(focusOrder, '<button tabindex="0">Close</button>');
  });

  it("ignores a focusable div in a hidden subtree", () => {
    expectNoViolations(focusOrder, '<div hidden><div tabindex="0">Close</div></div>');
  });
});
