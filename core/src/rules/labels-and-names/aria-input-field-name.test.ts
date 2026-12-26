import { describe, expect, it } from "vitest";
import { ariaInputFieldName } from "./aria-input-field-name";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/aria-input-field-name";

describe(RULE_ID, () => {
  it("reports an unnamed textbox", () => {
    const [violation] = expectViolations(ariaInputFieldName, '<div role="textbox"></div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts a textbox named by aria-label", () => {
    expectNoViolations(ariaInputFieldName, '<div role="textbox" aria-label="Username"></div>');
  });

  it("reports an unnamed slider alongside a named combobox", () => {
    expectViolations(
      ariaInputFieldName,
      `<div role="combobox" aria-label="Country"></div>
      <div role="slider" aria-valuenow="50"></div>`,
      { targets: ['[role="slider"]'] },
    );
  });

  it("leaves a native input with an explicit textbox role to form-label", () => {
    expectNoViolations(ariaInputFieldName, '<input type="text" role="textbox">');
  });
});
