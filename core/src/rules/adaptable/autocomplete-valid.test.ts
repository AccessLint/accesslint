import { describe, it } from "vitest";
import { autocompleteValid } from "./autocomplete-valid";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "adaptable/autocomplete-valid";

describe(RULE_ID, () => {
  // --- Valid values ---
  it("accepts a single field name", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="name">');
  });

  it("accepts a section and shipping prefix before the address field", () => {
    expectNoViolations(
      autocompleteValid,
      '<input type="text" autocomplete="section-blue shipping street-address">',
    );
  });

  it("accepts a contact type on a contact field", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="home tel">');
  });

  it("accepts a webauthn suffix", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="username webauthn">');
  });

  it("accepts autocomplete off", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="off">');
  });

  it("accepts autocomplete on", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="on">');
  });

  // --- Invalid values ---
  it("reports an unknown field name", () => {
    expectViolations(autocompleteValid, '<input type="text" autocomplete="nope">', {
      targets: ["input"],
      ruleId: RULE_ID,
      impact: "serious",
      messageMatches: /nope/,
    });
  });

  it("reports a shipping prefix without a field name", () => {
    expectViolations(
      autocompleteValid,
      '<input type="text" autocomplete="section-blue shipping">',
      { targets: ["input"] },
    );
  });

  it("reports a contact type on a non-contact field", () => {
    expectViolations(autocompleteValid, '<input type="text" autocomplete="home name">', {
      targets: ["input"],
    });
  });

  it("reports a second field name after the first", () => {
    expectViolations(autocompleteValid, '<input type="text" autocomplete="name email">', {
      targets: ["input"],
    });
  });

  // --- Skipped elements ---
  it("ignores a field without autocomplete", () => {
    expectNoViolations(autocompleteValid, '<input type="text">');
  });

  it("ignores empty autocomplete", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="">');
  });

  it("ignores an invalid value on an aria-hidden field", () => {
    expectNoViolations(
      autocompleteValid,
      '<input type="text" autocomplete="nope" aria-hidden="true">',
    );
  });

  it("ignores an invalid value on a disabled field", () => {
    expectNoViolations(autocompleteValid, '<input type="text" autocomplete="nope" disabled>');
  });

  it("ignores an invalid value on an aria-disabled field", () => {
    expectNoViolations(
      autocompleteValid,
      '<input type="text" autocomplete="nope" aria-disabled="true">',
    );
  });

  it("ignores an invalid value on a field hidden by CSS visibility", () => {
    expectNoViolations(
      autocompleteValid,
      '<input type="text" autocomplete="nope" style="visibility:hidden">',
    );
  });
});
