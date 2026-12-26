import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { metaRefresh } from "./meta-refresh";

const RULE_ID = "enough-time/meta-refresh";

describe(RULE_ID, () => {
  it("reports a delayed redirect and suggests removing the meta element", () => {
    const [violation] = expectViolations(
      metaRefresh,
      '<html><head><meta http-equiv="refresh" content="5;url=/new-page"></head></html>',
      { targets: ["meta"], ruleId: RULE_ID, impact: "critical", messageMatches: /\b5\b/ },
    );
    expect(violation.fix).toEqual({ type: "remove-element" });
  });

  it("accepts an immediate redirect", () => {
    expectNoViolations(
      metaRefresh,
      '<html><head><meta http-equiv="refresh" content="0;url=/new-page"></head></html>',
    );
  });

  it("reports a same-page refresh at 72,000 seconds", () => {
    expectViolations(
      metaRefresh,
      '<html><head><meta http-equiv="refresh" content="72000"></head></html>',
      { targets: ["meta"], messageMatches: /\b72000\b/ },
    );
  });

  it("accepts a same-page refresh one second above the long-delay boundary", () => {
    expectNoViolations(
      metaRefresh,
      '<html><head><meta http-equiv="refresh" content="72001"></head></html>',
    );
  });

  it("accepts a redirect one second above the long-delay boundary", () => {
    expectNoViolations(
      metaRefresh,
      '<html><head><meta http-equiv="refresh" content="72001;url=/new-page"></head></html>',
    );
  });
});
