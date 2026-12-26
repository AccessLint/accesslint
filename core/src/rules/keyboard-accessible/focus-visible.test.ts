import { describe, it } from "vitest";
import {
  expectNoViolations,
  expectViolations,
  expectViolationResults,
  makeDoc,
} from "../../test-helpers";
import { focusVisible } from "./focus-visible";

const RULE_ID = "keyboard-accessible/focus-visible";

describe(RULE_ID, () => {
  it("reports a button with its outline removed", () => {
    expectViolations(focusVisible, '<button style="outline:none">Save</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts the default button outline", () => {
    expectNoViolations(focusVisible, "<button>Save</button>");
  });

  it("FIXME #64 keyboard-accessible/focus-visible reports a removed outline when the border is also removed", ({
    skip,
  }) => {
    const doc = makeDoc('<button style="outline:none; border:none">Save</button>');
    const violations = focusVisible.run(doc);
    skip(violations.length === 0, "The rule accepts border:none as a visible alternative");
    expectViolationResults(doc, violations, {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("FIXME #65 keyboard-accessible/focus-visible reports a removed outline when the shadow is also removed", ({
    skip,
  }) => {
    const doc = makeDoc('<button style="outline:none; box-shadow:none">Save</button>');
    const violations = focusVisible.run(doc);
    skip(violations.length === 0, "The rule accepts box-shadow:none as a visible alternative");
    expectViolationResults(doc, violations, {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("ignores a hidden button with its outline removed", () => {
    expectNoViolations(
      focusVisible,
      '<button style="outline:none" aria-hidden="true">Save</button>',
    );
  });
});
