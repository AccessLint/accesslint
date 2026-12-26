import { describe, expect, it } from "vitest";
import { accessibleAuthentication } from "./accessible-authentication";
import { expectViolations, expectNoViolations, makeDoc } from "../../test-helpers";

const RULE_ID = "input-assistance/accessible-authentication";

describe(RULE_ID, () => {
  // --- Passing cases ---
  it("accepts autocomplete for a current password", () => {
    expectNoViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="current-password">',
    );
  });

  it("accepts autocomplete for a new password", () => {
    expectNoViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="new-password">',
    );
  });

  it("accepts a password field without autocomplete", () => {
    expectNoViolations(accessibleAuthentication, '<input type="password">');
  });

  it("accepts an empty autocomplete attribute", () => {
    expectNoViolations(accessibleAuthentication, '<input type="password" autocomplete="">');
  });

  it("ignores a text field with autocomplete disabled", () => {
    expectNoViolations(accessibleAuthentication, '<input type="text" autocomplete="off">');
  });

  it("accepts a paste handler that leaves the paste action intact", () => {
    expectNoViolations(accessibleAuthentication, '<input type="password" onpaste="handlePaste()">');
  });

  // --- Violations ---
  it("suggests current-password when a password field disables autocomplete", () => {
    const [violation] = expectViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="off">',
      { targets: ["input"], ruleId: RULE_ID, impact: "critical" },
    );
    expect(violation.fix).toEqual({
      type: "set-attribute",
      attribute: "autocomplete",
      value: "current-password",
    });
  });

  it("suggests removing a paste handler that returns false", () => {
    const [violation] = expectViolations(
      accessibleAuthentication,
      '<input type="password" onpaste="return false">',
      { targets: ["input"], impact: "critical" },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "onpaste" });
  });

  it("reports a paste handler that cancels the default action", () => {
    const [violation] = expectViolations(
      accessibleAuthentication,
      '<input type="password" onpaste="event.preventDefault()">',
      { targets: ["input"] },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "onpaste" });
  });

  it("suggests one applicable repair for a field blocking both autocomplete and paste", () => {
    // autocomplete=off triggers first, and we continue past it
    const [violation] = expectViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="off" onpaste="return false">',
      { targets: ["input"], impact: "critical" },
    );
    expect([
      { type: "set-attribute", attribute: "autocomplete", value: "current-password" },
      { type: "remove-attribute", attribute: "onpaste" },
    ]).toContainEqual(violation.fix);
  });

  it("matches each repair to the password field that needs it", () => {
    const doc = makeDoc(
      `<input id="login" type="password" autocomplete="off">
      <input id="new" type="password" autocomplete="new-password">
      <input id="confirm" type="password" onpaste="return false">`,
    );
    const violations = expectViolations(accessibleAuthentication, doc, {
      targets: ["#login", "#confirm"],
    });
    const repairs = violations.map(({ selector, fix }) => ({
      field: doc.querySelector(selector)?.id,
      fix,
    }));
    expect(repairs).toContainEqual({
      field: "login",
      fix: { type: "set-attribute", attribute: "autocomplete", value: "current-password" },
    });
    expect(repairs).toContainEqual({
      field: "confirm",
      fix: { type: "remove-attribute", attribute: "onpaste" },
    });
  });

  // --- Skipped elements ---
  it("ignores a password field hidden with aria-hidden", () => {
    expectNoViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="off" aria-hidden="true">',
    );
  });

  it("ignores a disabled password field", () => {
    expectNoViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="off" disabled>',
    );
  });

  it("ignores a password field disabled with aria-disabled", () => {
    expectNoViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="off" aria-disabled="true">',
    );
  });

  it("ignores a password field hidden by CSS visibility", () => {
    expectNoViolations(
      accessibleAuthentication,
      '<input type="password" autocomplete="off" style="visibility:hidden">',
    );
  });
});
