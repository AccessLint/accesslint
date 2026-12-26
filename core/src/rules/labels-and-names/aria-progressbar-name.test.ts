import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaProgressbarName } from "./aria-progressbar-name";

const RULE_ID = "labels-and-names/aria-progressbar-name";

describe(RULE_ID, () => {
  it("reports an unnamed progress bar even when it has a value", () => {
    const [violation] = expectViolations(
      ariaProgressbarName,
      '<div role="progressbar" aria-valuenow="50"></div>',
      { targets: ["div"], ruleId: RULE_ID, impact: "serious" },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts a progress bar named by aria-label", () => {
    expectNoViolations(
      ariaProgressbarName,
      '<div role="progressbar" aria-valuenow="50" aria-label="Upload progress"></div>',
    );
  });

  it("reports only the unnamed native progress bar", () => {
    expectViolations(
      ariaProgressbarName,
      `<progress id="upload" value="0.5" aria-label="Upload"></progress>
      <progress id="download" value="0.5"></progress>`,
      { targets: ["#download"] },
    );
  });
});
