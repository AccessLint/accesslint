import { describe, expect, it } from "vitest";
import { summaryName } from "./summary-name";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/summary-name";

describe(RULE_ID, () => {
  it("reports an empty disclosure summary and suggests adding text", () => {
    const [violation] = expectViolations(
      summaryName,
      "<details><summary></summary>More information</details>",
      { targets: ["summary"], ruleId: RULE_ID, impact: "serious" },
    );
    expect(violation.fix).toMatchObject({ type: "add-text-content" });
  });

  it("accepts a summary named by its text", () => {
    expectNoViolations(
      summaryName,
      "<details><summary>Details</summary>More information</details>",
    );
  });

  it("reports a whitespace-only summary", () => {
    expectViolations(summaryName, "<details><summary>   </summary>More information</details>", {
      targets: ["summary"],
    });
  });

  it("accepts a summary named by aria-label", () => {
    expectNoViolations(summaryName, '<details><summary aria-label="Details"></summary></details>');
  });

  it("accepts a summary named by aria-labelledby", () => {
    expectNoViolations(
      summaryName,
      `<span id="label">Details</span>
      <details><summary aria-labelledby="label"></summary></details>`,
    );
  });

  it("reports a summary whose label reference is unresolved", () => {
    expectViolations(
      summaryName,
      '<details><summary aria-labelledby="label"></summary></details>',
      {
        targets: ["summary"],
      },
    );
  });

  it("accepts a summary named by an image's alt text", () => {
    expectNoViolations(
      summaryName,
      '<details><summary><img src="info.png" alt="Details"></summary></details>',
    );
  });

  it("checks only the first summary in each disclosure", () => {
    expectViolations(
      summaryName,
      `<details id="shipping"><summary>Shipping</summary><summary></summary></details>
      <details id="returns"><summary></summary><summary>Returns</summary></details>`,
      { targets: ["#returns > summary:first-child"] },
    );
  });
});
