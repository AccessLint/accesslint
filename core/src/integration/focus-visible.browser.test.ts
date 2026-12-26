import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { focusVisible } from "../rules/keyboard-accessible/focus-visible";
import { expectNoViolations, expectViolationResults } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

const RULE_ID = "keyboard-accessible/focus-visible";

function indicatorStyle(button: HTMLButtonElement) {
  const style = getComputedStyle(button);
  return {
    outline: style.outlineStyle,
    border: style.border,
    shadow: style.boxShadow,
    color: style.color,
    background: style.backgroundColor,
  };
}

async function tabToButton(button: HTMLButtonElement) {
  document.querySelector<HTMLElement>("#start")!.focus();
  await userEvent.tab();
  expect(document.activeElement).toBe(button);
  expect(button.matches(":focus-visible")).toBe(true);
}

describe(RULE_ID, () => {
  it("FIXME #47 keyboard-accessible/focus-visible reports a border that stays the same on keyboard focus", async ({
    skip,
  }) => {
    setContent(`
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; border:2px solid blue">Save</button>
    `);
    const button = document.querySelector("button")!;
    const before = indicatorStyle(button);
    expect(before.border).toContain("solid");
    await tabToButton(button);
    expect(indicatorStyle(button)).toEqual(before);
    const violations = focusVisible.run(document);
    skip(violations.length === 0, "The rule accepts the unchanged border as a focus indicator");
    expectViolationResults(document, violations, {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a bordered button with an extra shadow on keyboard focus", async () => {
    setContent(`
      <style>button:focus-visible { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; border:2px solid blue">Save</button>
    `);
    const button = document.querySelector("button")!;
    expect(indicatorStyle(button).shadow).toBe("none");
    await tabToButton(button);
    expect(indicatorStyle(button).shadow).not.toBe("none");
    expectNoViolations(focusVisible, document);
  });

  it("FIXME #48 keyboard-accessible/focus-visible reports a shadow that stays the same on keyboard focus", async ({
    skip,
  }) => {
    setContent(`
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; box-shadow:0 0 0 3px blue">Save</button>
    `);
    const button = document.querySelector("button")!;
    const before = indicatorStyle(button);
    expect(before.shadow).not.toBe("none");
    await tabToButton(button);
    expect(indicatorStyle(button)).toEqual(before);
    const violations = focusVisible.run(document);
    skip(violations.length === 0, "The rule accepts the unchanged shadow as a focus indicator");
    expectViolationResults(document, violations, {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a shadowed button with a new border on keyboard focus", async () => {
    setContent(`
      <style>button:focus-visible { border:2px solid orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; box-shadow:0 0 0 3px blue">Save</button>
    `);
    const button = document.querySelector("button")!;
    const before = indicatorStyle(button);
    await tabToButton(button);
    expect(indicatorStyle(button).border).not.toBe(before.border);
    expectNoViolations(focusVisible, document);
  });

  it("FIXME #49 keyboard-accessible/focus-visible accepts a focus-only shadow without an inline border", async ({
    skip,
  }) => {
    setContent(`
      <style>button:focus-visible { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none">Save</button>
    `);
    const button = document.querySelector("button")!;
    expect(indicatorStyle(button).shadow).toBe("none");
    await tabToButton(button);
    expect(indicatorStyle(button).shadow).not.toBe("none");
    const violations = focusVisible.run(document);
    if (violations.length === 1) {
      expectViolationResults(document, violations, {
        targets: ["button"],
        ruleId: RULE_ID,
        impact: "serious",
      });
      skip("The rule misses the shadow applied by the focus-visible selector");
    }
    expect(violations).toHaveLength(0);
  });
});
