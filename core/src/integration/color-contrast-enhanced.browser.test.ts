import { describe, it } from "vitest";
import { colorContrastEnhanced } from "../rules/distinguishable/color-contrast-enhanced";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("AAA contrast in Chromium", () => {
  it("reports normal text just below the 7:1 threshold", () => {
    setContent(`
      <style>body { color: #5a5a5a; background: white }</style>
      <p>Caption</p>
    `);
    expectViolations(colorContrastEnhanced, document, {
      targets: ["p"],
      impact: "serious",
      contextMatches: /6\.9:1.*7:1/,
    });
  });

  it("accepts normal text just above the 7:1 threshold", () => {
    setContent(`
      <style>body { color: #595959; background: white }</style>
      <p>Caption</p>
    `);
    expectNoViolations(colorContrastEnhanced, document);
  });

  it("accepts 4.54:1 for a default heading but reports the paragraph", () => {
    setContent(`
      <style>.muted { color: #767676; background: white }</style>
      <h1 class="muted">Heading</h1>
      <p class="muted">Caption</p>
    `);
    expectViolations(colorContrastEnhanced, document, {
      targets: ["p"],
      contextMatches: /4\.54:1.*7:1/,
    });
  });

  it("reports a default heading just below the 4.5:1 threshold", () => {
    setContent(`
      <style>.muted { color: #777; background: white }</style>
      <h1 class="muted">Heading</h1>
    `);
    expectViolations(colorContrastEnhanced, document, {
      targets: ["h1"],
      contextMatches: /4\.48:1.*4\.5:1/,
    });
  });
});
