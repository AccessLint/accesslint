import { describe, expect, it } from "vitest";
import { wordSpacing } from "../rules/distinguishable/word-spacing";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("distinguishable/word-spacing", () => {
  it("reports inline !important word spacing below 0.16 times the computed font size", () => {
    setContent(`
      <style>p { font-size:20px }</style>
      <p style="word-spacing:3px !important">Train times</p>
    `);
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.wordSpacing).toBe("3px");
    expectViolations(wordSpacing, document, { targets: ["p"], impact: "serious" });
  });

  it("accepts inline !important word spacing at 0.16 times the computed font size", () => {
    setContent(`
      <style>p { font-size:20px }</style>
      <p style="word-spacing:3.2px !important">Train times</p>
    `);
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.wordSpacing).toBe("3.2px");
    expectNoViolations(wordSpacing, document);
  });

  it("ignores the same tight !important word spacing declared in a stylesheet", () => {
    setContent(`
      <style>p { font-size:20px; word-spacing:3px !important }</style>
      <p>Train times</p>
    `);
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.wordSpacing).toBe("3px");
    expectNoViolations(wordSpacing, document);
  });
});
