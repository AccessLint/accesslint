import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaTooltipName } from "./aria-tooltip-name";

const RULE_ID = "labels-and-names/aria-tooltip-name";

describe(RULE_ID, () => {
  it("reports an empty tooltip and suggests adding text", () => {
    const [violation] = expectViolations(ariaTooltipName, '<div role="tooltip"></div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-text-content" });
  });

  it("accepts tooltip text as its name", () => {
    expectNoViolations(ariaTooltipName, '<div role="tooltip">Open settings</div>');
  });
});
