import { assert, describe, expect, it } from "vitest";
import { expectNoViolations, expectViolationResults, makeDoc } from "../test-helpers";
import { runAudit } from "./index";
import { accessibleAuthentication } from "./input-assistance/accessible-authentication";
import { tabindex } from "./keyboard-accessible/tabindex";

describe("Mechanical audit repairs", () => {
  it("restores the button's natural tab order without changing the other button", () => {
    const doc = makeDoc(`
      <html lang="en"><head><title>Orders</title></head>
      <body><main><h1>Orders</h1>
        <button tabindex="3">Save</button><button id="other">Cancel</button>
      </main></body></html>
    `);
    const other = doc.querySelector("#other")!;
    const original = other.outerHTML;
    const before = runAudit(doc);
    expect(before.skippedRules).toEqual([]);
    expectViolationResults(doc, before.violations, {
      ruleId: "keyboard-accessible/tabindex",
      targets: ["button[tabindex]"],
    });
    const { element, fix } = before.violations[0];
    assert(element && fix?.type === "set-attribute");
    element.setAttribute(fix.attribute, fix.value);

    expect(element.getAttribute("tabindex")).toBe("0");
    expect(other.outerHTML).toBe(original);
    expectNoViolations(tabindex, doc);
    expect(runAudit(doc)).toMatchObject({ violations: [], skippedRules: [] });
  });

  it("removes the password paste blocker without changing the sign-in button", () => {
    const doc = makeDoc(`
      <html lang="en"><head><title>Sign in</title></head>
      <body><main><h1>Sign in</h1>
        <label>Password<input type="password" onpaste="return false"></label>
        <button>Sign in</button>
      </main></body></html>
    `);
    const button = doc.querySelector("button")!;
    const original = button.outerHTML;
    const before = runAudit(doc);
    expect(before.skippedRules).toEqual([]);
    expectViolationResults(doc, before.violations, {
      ruleId: "input-assistance/accessible-authentication",
      targets: ['input[type="password"]'],
    });
    const { element, fix } = before.violations[0];
    assert(element && fix?.type === "remove-attribute");
    element.removeAttribute(fix.attribute);

    expect(element.hasAttribute("onpaste")).toBe(false);
    expect(button.outerHTML).toBe(original);
    expectNoViolations(accessibleAuthentication, doc);
    expect(runAudit(doc)).toMatchObject({ violations: [], skippedRules: [] });
  });
});
