import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { bypass } from "./bypass";

describe("navigable/bypass", () => {
  it("reports a page with no bypass mechanism", () => {
    expectViolations(bypass, "<div>Routes</div>", {
      targets: ["html"],
      ruleId: "navigable/bypass",
      impact: "serious",
    });
  });

  it("accepts a native main landmark", () => {
    expectNoViolations(bypass, "<main>Routes</main>");
  });

  it("accepts an explicit main landmark", () => {
    expectNoViolations(bypass, '<div role="main">Routes</div>');
  });

  it("accepts a heading as a navigation point", () => {
    expectNoViolations(bypass, "<h1>Routes</h1>");
  });

  it("reports the page when the only skip link has no destination", () => {
    expectViolations(bypass, '<a href="#routes">Skip to content</a><div>Routes</div>', {
      targets: ["html"],
    });
  });

  it("accepts a working skip link without landmarks or headings", () => {
    expectNoViolations(
      bypass,
      '<a href="#routes">Skip to content</a><div id="routes">Routes</div>',
    );
  });
});
