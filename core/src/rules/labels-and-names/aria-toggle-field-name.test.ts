import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaToggleFieldName } from "./aria-toggle-field-name";

const RULE_ID = "labels-and-names/aria-toggle-field-name";

describe(RULE_ID, () => {
  it("reports an unnamed checkbox", () => {
    const [violation] = expectViolations(
      ariaToggleFieldName,
      '<div role="checkbox" aria-checked="false"></div>',
      { targets: ["div"], ruleId: RULE_ID, impact: "serious" },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts a checkbox named by text content", () => {
    expectNoViolations(
      ariaToggleFieldName,
      '<div role="checkbox" aria-checked="false">Subscribe</div>',
    );
  });

  it("accepts a switch named by aria-label", () => {
    expectNoViolations(
      ariaToggleFieldName,
      '<div role="switch" aria-checked="true" aria-label="Dark mode"></div>',
    );
  });

  it("leaves a native checkbox with an explicit switch role to form-label", () => {
    expectNoViolations(ariaToggleFieldName, '<input type="checkbox" role="switch">');
  });
});
