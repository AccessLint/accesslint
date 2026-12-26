import { describe, expect, it } from "vitest";
import { inputButtonName } from "./input-button-name";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/input-button-name";

describe(RULE_ID, () => {
  it("reports an input button without a value and suggests adding one", () => {
    const [violation] = expectViolations(inputButtonName, '<input type="button">', {
      targets: ["input"],
      ruleId: RULE_ID,
      impact: "critical",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "value" });
  });

  it("accepts an input button with a visible value", () => {
    expectNoViolations(inputButtonName, '<input type="button" value="Save">');
  });

  it("reports a button with an explicitly empty value", () => {
    expectViolations(inputButtonName, '<input type="button" value="">', { targets: ["input"] });
  });

  it("accepts an input button named by aria-label", () => {
    expectNoViolations(inputButtonName, '<input type="button" aria-label="Save">');
  });

  it("accepts an input button named by aria-labelledby", () => {
    expectNoViolations(
      inputButtonName,
      '<span id="label">Save</span><input type="button" aria-labelledby="label">',
    );
  });

  it("accepts the default submit label when the value is absent", () => {
    expectNoViolations(inputButtonName, '<input type="submit">');
  });

  it("reports a submit input with an explicitly empty value", () => {
    expectViolations(inputButtonName, '<input type="submit" value="">', { targets: ["input"] });
  });

  it("accepts the default reset label when the value is absent", () => {
    expectNoViolations(inputButtonName, '<input type="reset">');
  });

  it("reports a reset input with an explicitly empty value", () => {
    expectViolations(inputButtonName, '<input type="reset" value="">', { targets: ["input"] });
  });

  it("ignores an input button hidden with aria-hidden", () => {
    expectNoViolations(inputButtonName, '<input type="button" aria-hidden="true">');
  });

  it("ignores an input button under a hidden ancestor", () => {
    expectNoViolations(inputButtonName, '<div aria-hidden="true"><input type="button"></div>');
  });

  it("ignores an input button hidden by CSS visibility", () => {
    expectNoViolations(inputButtonName, '<input type="button" style="visibility:hidden">');
  });

  it("ignores text inputs", () => {
    expectNoViolations(inputButtonName, '<input type="text">');
  });
});
