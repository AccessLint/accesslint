import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { scopeAttrValid } from "./scope-attr-valid";

const RULE_ID = "adaptable/scope-attr-valid";

describe(RULE_ID, () => {
  it("reports the header with an invalid column scope", () => {
    expectViolations(
      scopeAttrValid,
      `<table>
        <tr><th scope="col">Name</th><th scope="column">Age</th></tr>
        <tr><th scope="row">Sam</th><td>30</td></tr>
      </table>`,
      {
        targets: ['th[scope="column"]'],
        ruleId: RULE_ID,
        impact: "moderate",
        messageMatches: /column/,
      },
    );
  });

  it("accepts column and row headers regardless of case", () => {
    expectNoViolations(
      scopeAttrValid,
      `<table>
        <tr><th scope="col">Name</th><th scope="COL">Age</th></tr>
        <tr><th scope="row">Sam</th><td>30</td></tr>
      </table>`,
    );
  });

  it("accepts column and row group headers", () => {
    expectNoViolations(
      scopeAttrValid,
      `<table>
        <colgroup span="2"></colgroup>
        <thead><tr><th scope="colgroup" colspan="2">Group</th></tr></thead>
        <tbody><tr><th scope="rowgroup">Subgroup</th><td>Data</td></tr></tbody>
      </table>`,
    );
  });
});
