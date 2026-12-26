import { describe, expect, it } from "vitest";
import { ariaValidAttrValue } from "./aria-valid-attr-value";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "aria/aria-valid-attr-value";

describe(RULE_ID, () => {
  it("reports an invalid boolean and suggests a boolean value", () => {
    const [violation] = expectViolations(ariaValidAttrValue, '<div aria-hidden="yes">Text</div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "critical",
      messageMatches: /yes/,
    });
    expect(violation.fix).toEqual({
      type: "set-attribute",
      attribute: "aria-hidden",
      value: "false",
    });
  });

  it("accepts a boolean value", () => {
    expectNoViolations(ariaValidAttrValue, '<div aria-hidden="true">Text</div>');
  });

  it("reports an invalid tristate value", () => {
    expectViolations(ariaValidAttrValue, '<div role="checkbox" aria-checked="some"></div>', {
      targets: ["div"],
      messageMatches: /some/,
    });
  });

  it("accepts mixed on a tristate checkbox", () => {
    expectNoViolations(ariaValidAttrValue, '<div role="checkbox" aria-checked="mixed"></div>');
  });

  it("reports an unrecognized live region token", () => {
    expectViolations(ariaValidAttrValue, '<div aria-live="urgent"></div>', {
      targets: ["div"],
      messageMatches: /urgent/,
    });
  });

  it("accepts a recognized live region token", () => {
    expectNoViolations(ariaValidAttrValue, '<div aria-live="polite"></div>');
  });

  it("accepts aria-labelledby pointing to an existing ID", () => {
    expectNoViolations(
      ariaValidAttrValue,
      '<span id="action">Save</span><button aria-labelledby="action"></button>',
    );
  });

  // IDREF resolution: ACT rule 6a7281 is spec-ambiguous about whether the
  // referenced id must exist. axe-core takes the same position we do —
  // syntactically-valid IDREF is sufficient. The missing-target case is
  // instead surfaced by the element-specific name rules (button-name,
  // summary-name, etc.), which do check resolution when computing the
  // accessible name.
  it("leaves missing label targets to the accessible name rules", () => {
    expectNoViolations(ariaValidAttrValue, '<button aria-labelledby="action"></button>');
  });

  it("reports a non-numeric slider value", () => {
    expectViolations(ariaValidAttrValue, '<div role="slider" aria-valuenow="high"></div>', {
      targets: ["div"],
      messageMatches: /high/,
    });
  });

  it("accepts a fractional slider value", () => {
    expectNoViolations(ariaValidAttrValue, '<div role="slider" aria-valuenow="2.5"></div>');
  });

  it("reports a fractional heading level", () => {
    expectViolations(ariaValidAttrValue, '<div role="heading" aria-level="2.5">News</div>', {
      targets: ["div"],
      messageMatches: /aria-level/,
    });
  });

  it("accepts an integer heading level", () => {
    expectNoViolations(ariaValidAttrValue, '<div role="heading" aria-level="2">News</div>');
  });
});
