import { describe, it } from "vitest";
import { labelTitleOnly } from "./label-title-only";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/label-title-only";

describe(RULE_ID, () => {
  it("reports an input named only by its title", () => {
    expectViolations(labelTitleOnly, '<input id="search" title="Search">', {
      targets: ["#search"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a title alongside an associated label", () => {
    expectNoViolations(
      labelTitleOnly,
      '<label for="search">Search</label><input id="search" title="Search">',
    );
  });

  it("accepts an image's alt text in an associated label", () => {
    expectNoViolations(
      labelTitleOnly,
      '<label for="search"><img alt="Search"></label><input id="search" title="Find a book">',
    );
  });

  it("accepts an image's alt text in a wrapping label", () => {
    expectNoViolations(
      labelTitleOnly,
      '<label><img alt="Search"><input title="Find a book"></label>',
    );
  });

  it("reports a title-only input when its label contains only a decorative image", () => {
    expectViolations(
      labelTitleOnly,
      '<label for="search"><img alt=""></label><input id="search" title="Find a book">',
      { targets: ["#search"] },
    );
  });

  it("reports a title-only input when its associated label contains only whitespace", () => {
    expectViolations(
      labelTitleOnly,
      '<label for="search">   </label><input id="search" title="Search">',
      { targets: ["#search"] },
    );
  });

  it("accepts a title alongside a wrapping label", () => {
    expectNoViolations(labelTitleOnly, '<label>Search <input title="Search"></label>');
  });

  it("accepts a title alongside aria-label", () => {
    expectNoViolations(labelTitleOnly, '<input title="Search" aria-label="Search">');
  });

  it("accepts a title alongside an associated aria-labelledby reference", () => {
    expectNoViolations(
      labelTitleOnly,
      '<span id="label">Find a book</span><input title="Search" aria-labelledby="label">',
    );
  });

  it("reports a title-only input when aria-labelledby points to a missing label", () => {
    expectViolations(labelTitleOnly, '<input title="Search" aria-labelledby="label">', {
      targets: ["input"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("reports a title-only input when it references itself", () => {
    expectViolations(
      labelTitleOnly,
      '<input id="search" title="Search" aria-labelledby="search">',
      { targets: ["input"] },
    );
  });

  it("accepts a referenced image's text alternative as a label", () => {
    expectNoViolations(
      labelTitleOnly,
      '<img id="label" alt="Find a book" src="search.svg"><input title="Search" aria-labelledby="label">',
    );
  });

  it("ignores an input with no title", () => {
    expectNoViolations(labelTitleOnly, "<input>");
  });

  it("ignores an empty title", () => {
    expectNoViolations(labelTitleOnly, '<input title="">');
  });

  it("reports a select named only by its title", () => {
    expectViolations(labelTitleOnly, '<select title="Country"><option>England</option></select>', {
      targets: ["select"],
    });
  });

  it("reports a textarea named only by its title", () => {
    expectViolations(labelTitleOnly, '<textarea title="Message"></textarea>', {
      targets: ["textarea"],
    });
  });

  it("ignores hidden inputs", () => {
    expectNoViolations(labelTitleOnly, '<input type="hidden" title="Search">');
  });

  it("ignores submit buttons", () => {
    expectNoViolations(labelTitleOnly, '<input type="submit" title="Search">');
  });

  it("ignores an input hidden with aria-hidden", () => {
    expectNoViolations(labelTitleOnly, '<input title="Search" aria-hidden="true">');
  });
});
