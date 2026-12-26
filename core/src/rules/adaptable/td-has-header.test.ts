import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { tdHasHeader } from "./td-has-header";

const RULE_ID = "adaptable/td-has-header";

describe(RULE_ID, () => {
  it("reports the fourth data cell when only three columns have headers", () => {
    expectViolations(
      tdHasHeader,
      `<table>
        <tr><th>A</th><th>B</th><th>C</th></tr>
        <tr><td>1</td><td>2</td><td>3</td><td>4</td></tr>
      </table>`,
      { targets: ["td:last-child"], ruleId: RULE_ID, impact: "serious" },
    );
  });

  it("accepts the same data row with a fourth column header", () => {
    expectNoViolations(
      tdHasHeader,
      `<table>
        <tr><th>A</th><th>B</th><th>C</th><th>D</th></tr>
        <tr><td>1</td><td>2</td><td>3</td><td>4</td></tr>
      </table>`,
    );
  });

  it("accepts a column header spanning the last two cells", () => {
    expectNoViolations(
      tdHasHeader,
      `<table>
        <tr><th>A</th><th>B</th><th colspan="2">C</th></tr>
        <tr><td>1</td><td>2</td><td>3</td><td>4</td></tr>
      </table>`,
    );
  });

  it("ignores an unlabelled column in a small table", () => {
    // 2x2 table - small, passes
    expectNoViolations(
      tdHasHeader,
      `<table>
        <tr><th>A</th></tr>
        <tr><td>1</td><td>2</td></tr>
      </table>`,
    );
  });

  it("accepts a data row with scoped headers", () => {
    expectNoViolations(
      tdHasHeader,
      `<table>
        <tr><th scope="col">A</th><th scope="col">B</th><th scope="col">C</th><th scope="col">D</th></tr>
        <tr><td>1</td><td>2</td><td>3</td><td>4</td></tr>
      </table>`,
    );
  });

  it("ignores an unlabelled column in a presentational table", () => {
    expectNoViolations(
      tdHasHeader,
      `<table role="presentation">
        <tr><th>A</th><th>B</th><th>C</th></tr>
        <tr><td>1</td><td>2</td><td>3</td><td>4</td></tr>
      </table>`,
    );
  });
});
