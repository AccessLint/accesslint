import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations, makeDoc } from "../../test-helpers";
import { definitionList } from "./definition-list";

const RULE_ID = "adaptable/definition-list";

describe(RULE_ID, () => {
  it("reports the description list containing a paragraph and names the invalid child", () => {
    const doc = makeDoc(
      `<dl><div><dt>Duration</dt><dd>30 min</dd></div></dl>
      <dl id="distance"><dt>Distance</dt><dd>5 km</dd><p>3.1 miles</p></dl>`,
    );
    const [violation] = expectViolations(definitionList, doc, {
      targets: ["#distance"],
      ruleId: RULE_ID,
      impact: "serious",
      messageMatches: /<p>/,
    });
    expect(violation.element).toBe(doc.getElementById("distance"));
  });

  it("accepts definitions both inside a div and directly inside a description list", () => {
    expectNoViolations(
      definitionList,
      `<dl><div><dt>Duration</dt><dd>30 min</dd></div></dl>
      <dl id="distance"><dt>Distance</dt><dd>5 km</dd><dd>3.1 miles</dd></dl>`,
    );
  });

  it("reports the description list containing bare text", () => {
    expectViolations(definitionList, "<dl><dt>Distance</dt><dd>5 km</dd>3.1 miles</dl>", {
      targets: ["dl"],
      messageMatches: /\btext\b/i,
    });
  });
});
