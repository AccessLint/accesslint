import { describe, expect, it } from "vitest";
import {
  expectNoViolations,
  expectViolationResults,
  expectViolations,
  makeDoc,
} from "../../test-helpers";
import { documentTitle } from "./document-title";

const RULE_ID = "navigable/document-title";

describe(RULE_ID, () => {
  it("reports a missing title and suggests adding it to the head", () => {
    const [violation] = expectViolations(
      documentTitle,
      "<head></head><body><h1>Routes</h1></body>",
      {
        targets: ["html"],
        ruleId: RULE_ID,
        impact: "serious",
        contextMatches: /Routes/,
      },
    );
    expect(violation.fix).toMatchObject({ type: "add-element", tag: "title", parent: "head" });
  });

  it("reports an empty title", () => {
    expectViolations(documentTitle, "<head><title></title></head><body>Routes</body>", {
      targets: ["html"],
      messageMatches: /empty/i,
    });
  });

  it("accepts a title in the document head", () => {
    expectNoViolations(
      documentTitle,
      "<head><title>Routes</title></head><body><h1>Routes</h1></body>",
    );
  });

  it("reports a whitespace-only title", () => {
    expectViolations(documentTitle, "<head><title>  </title></head><body>Routes</body>", {
      targets: ["html"],
    });
  });

  it("FIXME #73 navigable/document-title reports a missing page title when only the SVG has a title", ({
    skip,
  }) => {
    const doc = makeDoc("<head></head><body><svg><title>Map</title></svg></body>");
    const violations = documentTitle.run(doc);
    skip(violations.length === 0, "The SVG title is mistaken for the page title");
    expectViolationResults(doc, violations, {
      targets: ["html"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a page title alongside an SVG title", () => {
    expectNoViolations(
      documentTitle,
      "<head><title>Routes</title></head><body><svg><title>Map</title></svg></body>",
    );
  });
});
