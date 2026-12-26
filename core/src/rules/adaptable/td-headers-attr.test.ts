import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { tdHeadersAttr } from "./td-headers-attr";

const RULE_ID = "adaptable/td-headers-attr";

describe(RULE_ID, () => {
  it("reports the cell referencing a missing header alongside a valid reference", () => {
    expectViolations(
      tdHeadersAttr,
      `<table>
        <tr><th id="name">Name</th><th id="age">Age</th></tr>
        <tr><th id="person" headers="name">Sam</th><td headers="person years">30</td></tr>
      </table>`,
      { targets: ["td"], ruleId: RULE_ID, impact: "serious", messageMatches: /years/ },
    );
  });

  it("accepts references to both the row and column headers", () => {
    expectNoViolations(
      tdHeadersAttr,
      `<table>
        <tr><th id="name">Name</th><th id="age">Age</th></tr>
        <tr><th id="person" headers="name">Sam</th><td headers="person age">30</td></tr>
      </table>`,
    );
  });

  it("reports a cell referencing itself and accepts its sibling's header", () => {
    expectViolations(
      tdHeadersAttr,
      `<table>
        <tr><th id="name">Name</th><th id="age">Age</th></tr>
        <tr><td headers="name">Sam</td><td id="years" headers="years">30</td></tr>
      </table>`,
      { targets: ["#years"] },
    );
  });
});
