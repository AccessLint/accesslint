import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { emptyTableHeader } from "./empty-table-header";

const RULE_ID = "adaptable/empty-table-header";

describe(RULE_ID, () => {
  it("reports empty and whitespace-only headers on either side of a named header", () => {
    expectViolations(
      emptyTableHeader,
      "<table><tr><th></th><th>Name</th><th>   </th></tr></table>",
      { targets: ["th:first-child", "th:last-child"], ruleId: RULE_ID, impact: "minor" },
    );
  });

  it("accepts headers named by text or aria-label", () => {
    expectNoViolations(
      emptyTableHeader,
      '<table><tr><th aria-label="Select all"></th><th>Name</th><th>Age</th></tr></table>',
    );
  });

  it("ignores an unnamed header in a presentational table", () => {
    expectNoViolations(emptyTableHeader, '<table role="none"><tr><th></th></tr></table>');
  });

  it("ignores an unnamed header with aria-hidden", () => {
    expectNoViolations(emptyTableHeader, '<table><tr><th aria-hidden="true"></th></tr></table>');
  });
});
