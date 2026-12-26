import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations, makeDoc } from "../../test-helpers";
import { listChildren } from "./list-children";

const RULE_ID = "adaptable/list-children";

describe(RULE_ID, () => {
  it("reports the unordered list and identifies its invalid div child", () => {
    const [violation] = expectViolations(listChildren, "<ul><div>Products</div></ul>", {
      targets: ["ul"],
      ruleId: RULE_ID,
      impact: "serious",
      messageMatches: /<div>/,
    });
    expect(violation.html).toMatch(/^<ul\b/);
  });

  it("accepts a div with the listitem role as a direct child", () => {
    expectNoViolations(listChildren, '<ul><div role="listitem">Products</div></ul>');
  });

  it("reports an ordered list with a stray span after a valid item", () => {
    expectViolations(listChildren, "<ol><li>Products</li><span>Sale</span></ol>", {
      targets: ["ol"],
      messageMatches: /<span>/,
    });
  });

  it("reports a list with bare text between items", () => {
    expectViolations(listChildren, "<ul><li>Products</li>Sale<li>Help</li></ul>", {
      targets: ["ul"],
      messageMatches: /\btext\b/i,
    });
  });

  it("accepts native list items separated by whitespace", () => {
    expectNoViolations(listChildren, "<ul><li>Products</li> <li>Help</li></ul>");
  });

  it("accepts a style element alongside a list item", () => {
    expectNoViolations(listChildren, "<ul><style>li { color: red }</style><li>Products</li></ul>");
  });

  /** A mega-menu panel: wrapper <div>s nested a few levels around inner <ul>s. */
  it("accepts a mega-menu with wrappers around valid inner lists", () => {
    expectNoViolations(
      listChildren,
      `<ul><li>
        <div class="mega-menu"><div class="panel">
          <ul class="products"><li><ul><li>Sale</li></ul></li></ul>
        </div></div>
      </li></ul>`,
    );
  });

  it("reports the mega-menu list containing a stray div around a valid nested list", () => {
    const doc = makeDoc(
      `<ul><li>
        <div class="mega-menu"><div class="panel">
          <ul class="products"><div><ul><li>Sale</li></ul></div></ul>
        </div></div>
      </li></ul>`,
    );
    const [violation] = expectViolations(listChildren, doc, {
      targets: ["ul.products"],
      messageMatches: /<div>/,
    });
    expect(violation.element).toBe(doc.querySelector("ul.products"));
  });
});
