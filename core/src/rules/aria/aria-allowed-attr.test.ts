import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaAllowedAttr } from "./aria-allowed-attr";

const RULE_ID = "aria/aria-allowed-attr";

describe(RULE_ID, () => {
  it("reports aria-pressed on a link and identifies the unsupported attribute", () => {
    const [violation] = expectViolations(
      ariaAllowedAttr,
      '<div role="link" aria-pressed="true">Details</div>',
      { targets: ["div"], ruleId: RULE_ID, impact: "critical", messageMatches: /\blink\b/ },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "aria-pressed" });
  });

  it("accepts aria-pressed on a toggle button", () => {
    expectNoViolations(ariaAllowedAttr, '<div role="button" aria-pressed="true">Details</div>');
  });

  it("ignores the unsupported attribute on a hidden link", () => {
    expectNoViolations(
      ariaAllowedAttr,
      '<div role="link" aria-pressed="true" aria-hidden="true">Details</div>',
    );
  });

  it("accepts global name and description attributes", () => {
    expectNoViolations(
      ariaAllowedAttr,
      '<div role="button" aria-label="Close" aria-describedby="desc">X</div><p id="desc">Dismiss dialog</p>',
    );
  });

  it("reports aria-checked on a button", () => {
    expectViolations(ariaAllowedAttr, '<div role="button" aria-checked="true">Option</div>', {
      targets: ["div"],
      messageMatches: /aria-checked/,
    });
  });

  it("accepts aria-checked on a checkbox", () => {
    expectNoViolations(ariaAllowedAttr, '<div role="checkbox" aria-checked="true">Option</div>');
  });

  it("reports aria-sort on a data cell", () => {
    expectViolations(ariaAllowedAttr, '<div role="cell" aria-sort="ascending">Name</div>', {
      targets: ["div"],
      messageMatches: /aria-sort/,
    });
  });

  it("accepts aria-sort on a column header", () => {
    expectNoViolations(
      ariaAllowedAttr,
      '<div role="columnheader" aria-sort="ascending">Name</div>',
    );
  });

  it("checks attributes against a native button's implicit role", () => {
    expectViolations(ariaAllowedAttr, '<button aria-expanded="true" aria-level="2">Menu</button>', {
      targets: ["button"],
      messageMatches: /aria-level/,
    });
  });

  it("accepts aria-expanded on a native button", () => {
    expectNoViolations(ariaAllowedAttr, '<button aria-expanded="true">Menu</button>');
  });
});
