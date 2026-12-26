import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { frameFocusableContent } from "./frame-focusable-content";

const RULE_ID = "labels-and-names/frame-focusable-content";

describe(RULE_ID, () => {
  it("reports a frame removed from the tab order when it contains a button", () => {
    const [violation] = expectViolations(
      frameFocusableContent,
      '<iframe tabindex="-1" srcdoc="<button>Play</button>"></iframe>',
      { targets: ["iframe"], ruleId: RULE_ID, impact: "serious" },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "tabindex" });
  });

  it("accepts a frame in the tab order with the same button", () => {
    expectNoViolations(
      frameFocusableContent,
      '<iframe tabindex="0" srcdoc="<button>Play</button>"></iframe>',
    );
  });

  it("ignores a frame outside the tab order with only static text", () => {
    expectNoViolations(
      frameFocusableContent,
      '<iframe tabindex="-1" srcdoc="<p>Play</p>"></iframe>',
    );
  });
});
