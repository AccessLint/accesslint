import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { listitemParent } from "./listitem-parent";

const RULE_ID = "adaptable/listitem-parent";

describe(RULE_ID, () => {
  it("reports a list item whose parent is a plain div", () => {
    expectViolations(listitemParent, "<div><li>Products</li></div>", {
      targets: ["li"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a list item whose parent has the list role", () => {
    expectNoViolations(listitemParent, '<div role="list"><li>Products</li></div>');
  });

  it("accepts a list item in an unordered list", () => {
    expectNoViolations(listitemParent, "<ul><li>Products</li></ul>");
  });

  it("accepts a list item in an ordered list", () => {
    expectNoViolations(listitemParent, "<ol><li>Products</li></ol>");
  });

  it("accepts a list item in a native menu", () => {
    expectNoViolations(listitemParent, "<menu><li>Products</li></menu>");
  });

  it("reports only the list item directly in the body", () => {
    expectViolations(
      listitemParent,
      `<body>
        <ul><li>Products</li></ul>
        <li>Help</li>
      </body>`,
      { targets: ["body > li"] },
    );
  });

  it("ignores an orphaned list item hidden with aria-hidden", () => {
    expectNoViolations(listitemParent, '<div><li aria-hidden="true">Products</li></div>');
  });
});
