import { describe, it } from "vitest";
import { labelPlaceholderOnly } from "./label-placeholder-only";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/label-placeholder-only";

describe(RULE_ID, () => {
  it("reports an input named only by its placeholder", () => {
    expectViolations(labelPlaceholderOnly, '<input id="user" placeholder="Username">', {
      targets: ["#user"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a placeholder alongside an associated label", () => {
    expectNoViolations(
      labelPlaceholderOnly,
      '<label for="user">Username</label><input id="user" placeholder="Username">',
    );
  });

  it("reports a placeholder-only input when its label contains only whitespace", () => {
    expectViolations(
      labelPlaceholderOnly,
      '<label for="user">   </label><input id="user" placeholder="Username">',
      { targets: ["#user"] },
    );
  });

  it("accepts a placeholder alongside a wrapping label", () => {
    expectNoViolations(
      labelPlaceholderOnly,
      '<label>Username <input placeholder="Username"></label>',
    );
  });

  it("accepts a placeholder alongside aria-label", () => {
    expectNoViolations(
      labelPlaceholderOnly,
      '<input placeholder="Username" aria-label="Username">',
    );
  });

  it("accepts a placeholder alongside an associated aria-labelledby reference", () => {
    expectNoViolations(
      labelPlaceholderOnly,
      '<span id="label">Account name</span><input placeholder="Username" aria-labelledby="label">',
    );
  });

  it("reports a placeholder-only input when aria-labelledby points to a missing label", () => {
    expectViolations(
      labelPlaceholderOnly,
      '<input placeholder="Username" aria-labelledby="label">',
      {
        targets: ["input"],
        ruleId: RULE_ID,
        impact: "serious",
      },
    );
  });

  it("reports a placeholder-only input when its referenced label has no text", () => {
    expectViolations(
      labelPlaceholderOnly,
      '<span id="label"> </span><input placeholder="Username" aria-labelledby="label">',
      { targets: ["input"] },
    );
  });

  it("accepts a hidden label among missing references", () => {
    expectNoViolations(
      labelPlaceholderOnly,
      '<span id="label" hidden><span hidden>Account name</span></span><input placeholder="Username" aria-labelledby="missing label">',
    );
  });

  it("accepts a placeholder alongside a title", () => {
    expectNoViolations(labelPlaceholderOnly, '<input placeholder="Username" title="Username">');
  });

  it("ignores an input with no placeholder", () => {
    expectNoViolations(labelPlaceholderOnly, "<input>");
  });

  it("ignores an empty placeholder", () => {
    expectNoViolations(labelPlaceholderOnly, '<input placeholder="">');
  });

  it("reports a textarea named only by its placeholder", () => {
    expectViolations(labelPlaceholderOnly, '<textarea placeholder="Message"></textarea>', {
      targets: ["textarea"],
    });
  });

  it("ignores a placeholder on a select", () => {
    expectNoViolations(labelPlaceholderOnly, '<select placeholder="Country"></select>');
  });

  it("ignores hidden inputs", () => {
    expectNoViolations(labelPlaceholderOnly, '<input type="hidden" placeholder="Username">');
  });

  it("ignores submit buttons", () => {
    expectNoViolations(labelPlaceholderOnly, '<input type="submit" placeholder="Username">');
  });

  it("ignores an input hidden with aria-hidden", () => {
    expectNoViolations(labelPlaceholderOnly, '<input placeholder="Username" aria-hidden="true">');
  });
});
