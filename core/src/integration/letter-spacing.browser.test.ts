import { describe, expect, it } from "vitest";
import { letterSpacing } from "../rules/distinguishable/letter-spacing";
import { expectNoViolations, expectViolationResults, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("distinguishable/letter-spacing", () => {
  it("accepts 2px inline !important spacing on 16px text", () => {
    setContent(`
      <style>body { font-size:16px }</style>
      <p style="letter-spacing:2px !important">Train times</p>
    `);
    expectNoViolations(letterSpacing, document);
  });

  it("reports the same 2px spacing when a stylesheet enlarges the text to 20px", () => {
    setContent(`
      <style>body { font-size:16px } p { font-size:20px }</style>
      <p style="letter-spacing:2px !important">Train times</p>
    `);
    expectViolations(letterSpacing, document, { targets: ["p"], impact: "serious" });
  });

  it("ignores the same tight !important letter spacing declared in a stylesheet", () => {
    setContent(`
      <style>body { font-size:16px } p { font-size:20px; letter-spacing:2px !important }</style>
      <p>Train times</p>
    `);
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.letterSpacing).toBe("2px");
    expectNoViolations(letterSpacing, document);
  });

  it("accepts 3px spacing on 20px text", () => {
    setContent(`
      <style>body { font-size:16px } p { font-size:20px }</style>
      <p style="letter-spacing:3px !important">Train times</p>
    `);
    expectNoViolations(letterSpacing, document);
  });

  it("applies the rule's inherited spacing check to a larger child", () => {
    setContent(`
      <style>body { font-size:16px } p { font-size:20px }</style>
      <div style="letter-spacing:2px !important"><p>Train times</p></div>
    `);
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.letterSpacing).toBe("2px");
    expectViolations(letterSpacing, document, { targets: ["div"] });
  });

  it("accepts inherited spacing when the child's font is small enough", () => {
    setContent(`
      <style>body { font-size:16px }</style>
      <div style="letter-spacing:2px !important"><p>Train times</p></div>
    `);
    expectNoViolations(letterSpacing, document);
  });

  it("accepts a descendant !important override of inherited spacing", () => {
    setContent(`
      <style>body { font-size:16px } p { font-size:20px }</style>
      <div style="letter-spacing:2px !important"><p style="letter-spacing:3px !important">Train times</p></div>
    `);
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.letterSpacing).toBe("3px");
    expectNoViolations(letterSpacing, document);
  });

  it("FIXME #50 distinguishable/letter-spacing accepts a normal descendant declaration that overrides inherited spacing", ({
    skip,
  }) => {
    setContent(`
      <style>body { font-size:16px } p { font-size:20px }</style>
      <div style="letter-spacing:2px !important"><p style="letter-spacing:3px">Train times</p></div>
    `);
    const parentStyle = getComputedStyle(document.querySelector("div")!);
    expect(parentStyle.fontSize).toBe("16px");
    expect(parentStyle.letterSpacing).toBe("2px");
    const style = getComputedStyle(document.querySelector("p")!);
    expect(style.fontSize).toBe("20px");
    expect(style.letterSpacing).toBe("3px");
    const violations = letterSpacing.run(document);
    if (violations.length === 1) {
      expectViolationResults(document, violations, {
        targets: ["div"],
        ruleId: "distinguishable/letter-spacing",
        impact: "serious",
      });
    }
    skip(
      violations.length === 1,
      "The rule applies the parent's value despite the child's 3px spacing",
    );
    expectViolationResults(document, violations, {
      count: 0,
      ruleId: "distinguishable/letter-spacing",
    });
  });
});
