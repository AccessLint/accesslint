import { describe, it } from "vitest";
import { multipleLabels } from "./multiple-labels";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/multiple-labels";

describe(RULE_ID, () => {
  it("reports the input associated with two explicit labels", () => {
    expectViolations(
      multipleLabels,
      `<label for="name">Name</label>
      <label for="name">Full name</label>
      <input id="name">`,
      { targets: ["#name"], ruleId: RULE_ID, impact: "moderate", messageMatches: /\b2\b/ },
    );
  });

  it("accepts an input with one explicit label", () => {
    expectNoViolations(multipleLabels, '<label for="name">Name</label><input id="name">');
  });

  it("counts a wrapping label alongside a separate explicit label", () => {
    expectViolations(
      multipleLabels,
      `<label for="name">Name</label>
      <label>Full name <input id="name"></label>`,
      { targets: ["#name"], messageMatches: /\b2\b/ },
    );
  });

  it("counts a wrapping label with a matching for attribute only once", () => {
    expectNoViolations(multipleLabels, '<label for="name">Name <input id="name"></label>');
  });

  it("ignores labels whose for attributes have no matching input ID", () => {
    expectNoViolations(
      multipleLabels,
      `<label for="name">Name</label>
      <label for="name">Full name</label>
      <input>`,
    );
  });

  it("ignores a hidden input with two explicit labels", () => {
    expectNoViolations(
      multipleLabels,
      `<label for="name">Name</label>
      <label for="name">Full name</label>
      <input id="name" aria-hidden="true">`,
    );
  });
});
