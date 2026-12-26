import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaRoles } from "./aria-roles";

const RULE_ID = "aria/aria-roles";

describe(RULE_ID, () => {
  it("reports an unrecognized role and suggests removing it", () => {
    const [violation] = expectViolations(ariaRoles, '<div role="action">Save</div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "critical",
      messageMatches: /action/,
    });
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "role" });
  });

  it("accepts a recognized role", () => {
    expectNoViolations(ariaRoles, '<div role="button">Save</div>');
  });

  it("accepts a recognized fallback after an unknown role", () => {
    expectNoViolations(ariaRoles, '<div role="action button">Save</div>');
  });

  it("reports a chain with no recognized fallback", () => {
    expectViolations(ariaRoles, '<div role="action trigger">Save</div>', { targets: ["div"] });
  });
});
