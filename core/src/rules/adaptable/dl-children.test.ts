import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { dlChildren } from "./dl-children";

const RULE_ID = "adaptable/dl-children";

describe(RULE_ID, () => {
  it("reports both the term and the definition outside a description list", () => {
    expectViolations(dlChildren, "<dt>Distance</dt><dd>5 km</dd>", {
      targets: ["dt", "dd"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a term and definition directly inside a description list", () => {
    expectNoViolations(dlChildren, "<dl><dt>Distance</dt><dd>5 km</dd></dl>");
  });

  it("reports a term and definition grouped by a div outside a description list", () => {
    expectViolations(dlChildren, "<div><dt>Distance</dt><dd>5 km</dd></div>", {
      targets: ["div > dt", "div > dd"],
    });
  });

  it("accepts a term and definition grouped by a div inside a description list", () => {
    expectNoViolations(dlChildren, "<dl><div><dt>Distance</dt><dd>5 km</dd></div></dl>");
  });
});
