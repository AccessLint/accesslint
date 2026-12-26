import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { metaRefreshNoException } from "./meta-refresh-no-exception";

const RULE_ID = "enough-time/meta-refresh-no-exception";

describe(RULE_ID, () => {
  it("reports a delayed redirect and suggests removing the meta element", () => {
    const [violation] = expectViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="5;url=/new-page"></head></html>',
      { targets: ["meta"], ruleId: RULE_ID, impact: "critical", messageMatches: /\b5\b/ },
    );
    expect(violation.fix).toEqual({ type: "remove-element" });
  });

  it("accepts an immediate redirect", () => {
    expectNoViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="0;url=/new-page"></head></html>',
    );
  });

  it("reports a same-page refresh at 72,000 seconds", () => {
    expectViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="72000"></head></html>',
      { targets: ["meta"], messageMatches: /\b72000\b/ },
    );
  });

  it("still reports a same-page refresh at 72,001 seconds", () => {
    expectViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="72001"></head></html>',
      { targets: ["meta"], messageMatches: /\b72001\b/ },
    );
  });

  it("still reports a redirect at 72,001 seconds", () => {
    expectViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="72001;url=/new-page"></head></html>',
      { targets: ["meta"], messageMatches: /\b72001\b/ },
    );
  });

  it("accepts zero delay without a URL", () => {
    expectNoViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="0"></head></html>',
    );
  });

  it("ignores a malformed delay", () => {
    expectNoViolations(
      metaRefreshNoException,
      '<html><head><meta http-equiv="refresh" content="abc"></head></html>',
    );
  });
});
