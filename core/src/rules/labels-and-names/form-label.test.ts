import { describe, expect, it } from "vitest";
import { formLabel } from "./form-label";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/form-label";

describe(RULE_ID, () => {
  it("reports a text input when the label points elsewhere", () => {
    const [violation] = expectViolations(
      formLabel,
      '<label for="surname">Name</label><input id="name" type="text">',
      { targets: ["#name"], ruleId: RULE_ID, impact: "critical" },
    );
    expect(violation.fix).toMatchObject({ type: "suggest" });
  });

  it("accepts a text input with an associated label", () => {
    expectNoViolations(formLabel, '<label for="name">Name</label><input id="name" type="text">');
  });

  it("accepts a text input inside its label", () => {
    expectNoViolations(formLabel, '<label>Name <input type="text"></label>');
  });

  it("accepts a text input named by aria-label", () => {
    expectNoViolations(formLabel, '<input type="text" aria-label="Name">');
  });

  it("ignores hidden inputs", () => {
    expectNoViolations(formLabel, '<input type="hidden">');
  });

  it("leaves button inputs to the button naming rules", () => {
    expectNoViolations(formLabel, '<input type="submit"><input type="button"><input type="reset">');
  });

  it("reports an unlabelled textarea", () => {
    expectViolations(formLabel, "<textarea></textarea>", { targets: ["textarea"] });
  });

  it("reports a select whose options provide no label for the field", () => {
    expectViolations(formLabel, '<select id="country"><option>England</option></select>', {
      targets: ["#country"],
    });
  });

  it("accepts a select labelled separately from its options", () => {
    expectNoViolations(
      formLabel,
      '<label for="country">Country</label><select id="country"><option>England</option></select>',
    );
  });
});
