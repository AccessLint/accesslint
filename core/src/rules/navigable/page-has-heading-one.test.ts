import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { pageHasHeadingOne } from "./page-has-heading-one";

describe("navigable/page-has-heading-one", () => {
  it("reports the page when its only heading is level two", () => {
    expectViolations(pageHasHeadingOne, "<main><h2>Routes</h2></main>", {
      targets: ["html"],
      ruleId: "navigable/page-has-heading-one",
      impact: "moderate",
    });
  });

  it("accepts a native level-one heading", () => {
    expectNoViolations(pageHasHeadingOne, "<main><h1>Routes</h1></main>");
  });

  it("accepts a named h1 after an empty h1", () => {
    expectNoViolations(pageHasHeadingOne, "<h1></h1><h1>Routes</h1>");
  });

  it("accepts an ARIA level-one heading", () => {
    expectNoViolations(pageHasHeadingOne, '<div role="heading" aria-level="1">Routes</div>');
  });

  it("reports the page when its only h1 is empty", () => {
    expectViolations(pageHasHeadingOne, "<h1></h1>", { targets: ["html"] });
  });

  it("accepts an h1 named by aria-label", () => {
    expectNoViolations(pageHasHeadingOne, '<h1 aria-label="Routes"></h1>');
  });
});
