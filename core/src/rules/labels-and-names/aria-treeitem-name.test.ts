import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaTreeitemName } from "./aria-treeitem-name";

const RULE_ID = "labels-and-names/aria-treeitem-name";

describe(RULE_ID, () => {
  it("reports an unnamed tree item and suggests adding text", () => {
    const [violation] = expectViolations(ariaTreeitemName, '<div role="treeitem"></div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-text-content" });
  });

  it("accepts a tree item named by its text", () => {
    expectNoViolations(ariaTreeitemName, '<div role="treeitem">Documents</div>');
  });
});
