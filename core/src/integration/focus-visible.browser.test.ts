import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { createChunkedAudit, runAudit } from "../rules";
import { focusVisible } from "../rules/keyboard-accessible/focus-visible";
import { completeChunkedAudit, expectNoViolations, expectViolations } from "../test-helpers";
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
  it("checks the button reached by Tab and skips excluded controls with the same styles", async () => {
    setContent(`
      <span id="start" tabindex="-1">Actions</span>
      <button disabled tabindex="0" style="outline:none">Delete</button>
      <button tabindex="-1" style="outline:none">Back</button>
      <button tabindex="-2" style="outline:none">Next</button>
      <input type="hidden" tabindex="0" style="outline:none">
      <fieldset disabled><button style="outline:none">Retry</button></fieldset>
      <div inert><button style="outline:none">Copy</button></div>
      <div style="visibility:hidden"><button style="outline:none">Cancel</button></div>
      <button id="save" tabindex="0" style="outline:none">Save</button>
    `);
    await tabToButton(document.querySelector<HTMLButtonElement>("#save")!);
    expectViolations(focusVisible, document, { targets: ["#save"] });
  });

  it("reports a focus color change on a link with no painted border", async () => {
    setContent(`
      <style>a:focus-visible { border-color:red }</style>
      <span id="start" tabindex="-1">Actions</span>
      <a href="/timetable" style="outline:none">Timetable</a>
    `);
    const link = document.querySelector("a")!;
    document.querySelector<HTMLElement>("#start")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(link);
    expect(getComputedStyle(link).borderTopStyle).toBe("none");
    expectViolations(focusVisible, document, { targets: ["a"], impact: "serious" });
  });

  it("accepts a focus color change on a visible link border", async () => {
    setContent(`
      <style>a:focus-visible { border-color:red }</style>
      <span id="start" tabindex="-1">Actions</span>
      <a href="/timetable" style="outline:none; border-style:solid">Timetable</a>
    `);
    const link = document.querySelector("a")!;
    document.querySelector<HTMLElement>("#start")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(link);
    expect(getComputedStyle(link).borderTopStyle).toBe("solid");
    expect(getComputedStyle(link).borderTopColor).toBe("rgb(255, 0, 0)");
    expectNoViolations(focusVisible, document);
  });

  it("accepts a focus-only shadow before Tab without moving focus or firing focus events", async () => {
    setContent(`
      <style>button:focus { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none">Save</button>
    `);
    const start = document.querySelector<HTMLElement>("#start")!;
    const button = document.querySelector("button")!;
    start.focus();
    const changed = vi.fn();
    start.addEventListener("blur", changed);
    button.addEventListener("focus", changed);
    expect(indicatorStyle(button).shadow).toBe("none");
    expectNoViolations(focusVisible, document);
    expect(runAudit(document, { componentMode: true })).toMatchObject({
      violations: [],
      skippedRules: [],
    });
    expect(completeChunkedAudit(createChunkedAudit(document, { componentMode: true }))).toEqual({
      violations: [],
      skippedRules: [],
    });
    expect(document.activeElement).toBe(start);
    expect(changed).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(document.activeElement).toBe(button);
    expect(changed).toHaveBeenCalled();
    expect(indicatorStyle(button).shadow).not.toBe("none");
  });

  it("reports when the inline shadow removal wins over a focus rule", async () => {
    setContent(`
      <style>button:focus-visible { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; box-shadow:none">Save</button>
    `);
    const button = document.querySelector("button")!;
    await tabToButton(button);
    expect(indicatorStyle(button).shadow).toBe("none");
    expectViolations(focusVisible, document, { targets: ["button"] });
  });

  it("accepts an important focus shadow that wins over the inline removal", async () => {
    setContent(`
      <style>button:focus-visible { box-shadow:0 0 0 3px orange !important }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; box-shadow:none">Save</button>
    `);
    const button = document.querySelector("button")!;
    expect(indicatorStyle(button).shadow).toBe("none");
    await tabToButton(button);
    expect(indicatorStyle(button).shadow).not.toBe("none");
    expectNoViolations(focusVisible, document);
  });

  it("reports a focus shadow overridden by a more specific selector", async () => {
    setContent(`
      <style>#save { box-shadow:none } button:focus-visible { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button id="save" style="outline:none">Save</button>
    `);
    const button = document.querySelector("button")!;
    await tabToButton(button);
    expect(indicatorStyle(button).shadow).toBe("none");
    expectViolations(focusVisible, document, { targets: ["#save"] });
  });

  it("reports a focus declaration that repeats the resting shadow", async () => {
    setContent(`
      <style>button { box-shadow:0 0 0 3px orange } button:focus-visible { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none">Save</button>
    `);
    const button = document.querySelector("button")!;
    const before = indicatorStyle(button);
    await tabToButton(button);
    expect(indicatorStyle(button)).toEqual(before);
    expectViolations(focusVisible, document, { targets: ["button"] });
  });

  it("reports a border that stays the same on keyboard focus", async () => {
    setContent(`
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; border:2px solid blue">Save</button>
    `);
    const button = document.querySelector("button")!;
    const before = indicatorStyle(button);
    expect(before.border).toContain("solid");
    await tabToButton(button);
    expect(indicatorStyle(button)).toEqual(before);
    expectViolations(focusVisible, document, {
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

  it("reports a shadow that stays the same on keyboard focus", async () => {
    setContent(`
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none; box-shadow:0 0 0 3px blue">Save</button>
    `);
    const button = document.querySelector("button")!;
    const before = indicatorStyle(button);
    expect(before.shadow).not.toBe("none");
    await tabToButton(button);
    expect(indicatorStyle(button)).toEqual(before);
    expectViolations(focusVisible, document, {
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

  it("accepts a focus-only shadow without an inline border", async () => {
    setContent(`
      <style>button:focus-visible { box-shadow:0 0 0 3px orange }</style>
      <span id="start" tabindex="-1">Actions</span>
      <button style="outline:none">Save</button>
    `);
    const button = document.querySelector("button")!;
    expect(indicatorStyle(button).shadow).toBe("none");
    await tabToButton(button);
    expect(indicatorStyle(button).shadow).not.toBe("none");
    expectNoViolations(focusVisible, document);
  });
});
