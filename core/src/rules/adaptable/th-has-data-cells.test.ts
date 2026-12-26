import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { thHasDataCells } from "./th-has-data-cells";

const RULE_ID = "adaptable/th-has-data-cells";

describe(RULE_ID, () => {
  it("reports the table once when its headers have no data cells", () => {
    expectViolations(thHasDataCells, "<table><tr><th>Name</th><th>Age</th></tr></table>", {
      targets: ["table"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a data row under the headers", () => {
    expectNoViolations(
      thHasDataCells,
      `<table>
        <tr><th>Name</th><th>Age</th></tr>
        <tr><td>Sam</td><td>30</td></tr>
      </table>`,
    );
  });

  it("ignores a presentational table containing only headers", () => {
    expectNoViolations(
      thHasDataCells,
      '<table role="presentation"><tr><th>Name</th><th>Age</th></tr></table>',
    );
  });
});
