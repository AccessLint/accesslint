import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { emptyHeading } from "./empty-heading";

const RULE_ID = "navigable/empty-heading";

describe(RULE_ID, () => {
  it("reports an empty heading and suggests adding text", () => {
    const [violation] = expectViolations(emptyHeading, "<h1></h1>", {
      targets: ["h1"],
      ruleId: RULE_ID,
      impact: "minor",
    });
    expect(violation.fix?.type).toBe("add-text-content");
  });

  it("accepts a heading with text", () => {
    expectNoViolations(emptyHeading, "<h1>Routes</h1>");
  });

  it("reports every empty heading and ignores the named sibling", () => {
    expectViolations(emptyHeading, "<h1></h1><h2></h2><h2>Rail</h2><h3></h3>", {
      targets: ["h1", "h2:first-of-type", "h3"],
    });
  });

  it("reports whitespace-only heading text", () => {
    expectViolations(emptyHeading, "<h1>   </h1>", { targets: ["h1"] });
  });

  it("reports an unnamed ARIA heading", () => {
    expectViolations(emptyHeading, '<div role="heading" aria-level="2"></div>', {
      targets: ["div"],
    });
  });

  it("accepts a heading named by aria-label", () => {
    expectNoViolations(emptyHeading, '<h1 aria-label="Routes"></h1>');
  });

  it("accepts a heading named by aria-labelledby", () => {
    expectNoViolations(
      emptyHeading,
      '<span id="title">Routes</span><h1 aria-labelledby="title"></h1>',
    );
  });

  it("ignores hidden headings", () => {
    expectNoViolations(emptyHeading, '<h1 aria-hidden="true"></h1>');
  });

  it("accepts nested text", () => {
    expectNoViolations(emptyHeading, "<h1><span>Routes</span></h1>");
  });

  it("reports a heading containing only a decorative image", () => {
    expectViolations(emptyHeading, '<h1><a href="/"><img src="logo.png" alt=""></a></h1>', {
      targets: ["h1"],
    });
  });

  it("accepts a heading named by a linked image alternative", () => {
    expectNoViolations(emptyHeading, '<h1><a href="/"><img src="logo.png" alt="Home"></a></h1>');
  });

  it("accepts a labelled image role inside a heading", () => {
    expectNoViolations(emptyHeading, '<h1><span role="img" aria-label="Logo"></span></h1>');
  });

  it("accepts a labelled SVG inside a heading", () => {
    expectNoViolations(emptyHeading, '<h1><svg aria-label="Logo"><path d="M0 0"/></svg></h1>');
  });

  it("accepts a heading named by the SVG title", () => {
    expectNoViolations(emptyHeading, '<h1><svg><title>Logo</title><path d="M0 0"/></svg></h1>');
  });

  it("accepts an image named by aria-label inside a heading", () => {
    expectNoViolations(emptyHeading, '<h1><img src="logo.png" aria-label="Logo"></h1>');
  });
});
