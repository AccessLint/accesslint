import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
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

  it("reports a missing page title when only the SVG has a title", () => {
    expectViolations(documentTitle, "<head></head><body><svg><title>Map</title></svg></body>", {
      targets: ["html"],
      ruleId: RULE_ID,
      impact: "serious",
      messageMatches: /missing/i,
    });
  });

  it("accepts a page title alongside an SVG title", () => {
    expectNoViolations(
      documentTitle,
      "<head><title>Routes</title></head><body><svg><title>Map</title></svg></body>",
    );
  });

  it("accepts a page title parsed in the body after an SVG", () => {
    expectNoViolations(
      documentTitle,
      "<body><svg><title></title></svg><title>Routes</title></body>",
    );
  });

  it("ignores a standalone SVG document", () => {
    const doc = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      "image/svg+xml",
    );
    expectNoViolations(documentTitle, doc);
  });
});
