import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { headingOrder } from "./heading-order";

describe("navigable/heading-order", () => {
  it("reports the heading that skips a level and suggests the missing level", () => {
    expectViolations(headingOrder, "<h1>Routes</h1><h3>North</h3>", {
      targets: ["h3"],
      ruleId: "navigable/heading-order",
      impact: "moderate",
      messageMatches: /\bh2\b/,
      contextMatches: /Routes/,
    });
  });

  it("accepts sequential headings", () => {
    expectNoViolations(headingOrder, "<h1>Routes</h1><h2>Bus</h2><h3>North</h3>");
  });

  it("reports a skipped level when the intermediate heading is hidden", () => {
    expectViolations(headingOrder, "<h1>Routes</h1><h2 hidden>Bus</h2><h3>North</h3>", {
      targets: ["h3"],
      contextMatches: /Routes/,
    });
  });

  it("accepts sibling headings at the same level", () => {
    expectNoViolations(headingOrder, "<h1>Routes</h1><h2>Bus</h2><h2>Rail</h2>");
  });

  it("allows a return to a higher level", () => {
    expectNoViolations(headingOrder, "<h1>Routes</h1><h2>Bus</h2><h3>North</h3><h2>Rail</h2>");
  });

  it("ignores an out-of-order heading inside a hidden subtree", () => {
    expectNoViolations(
      headingOrder,
      '<h1>Routes</h1><div style="display:none"><h4>Popup</h4></div><h2>Bus</h2>',
    );
  });
});
