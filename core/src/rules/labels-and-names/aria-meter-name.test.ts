import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaMeterName } from "./aria-meter-name";

const RULE_ID = "labels-and-names/aria-meter-name";

describe(RULE_ID, () => {
  it("reports an unnamed meter even when it has a value", () => {
    const [violation] = expectViolations(
      ariaMeterName,
      '<div role="meter" aria-valuenow="70"></div>',
      {
        targets: ["div"],
        ruleId: RULE_ID,
        impact: "serious",
      },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts a meter named by aria-label", () => {
    expectNoViolations(
      ariaMeterName,
      '<div role="meter" aria-valuenow="70" aria-label="Battery level"></div>',
    );
  });

  it("reports an unnamed native meter", () => {
    expectViolations(ariaMeterName, '<meter value="0.7"></meter>', { targets: ["meter"] });
  });

  it("accepts a named native meter", () => {
    expectNoViolations(ariaMeterName, '<meter value="0.7" aria-label="Battery level"></meter>');
  });
});
