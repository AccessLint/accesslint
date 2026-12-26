import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { metaViewport } from "./meta-viewport";

const RULE_ID = "distinguishable/meta-viewport";

describe(RULE_ID, () => {
  it("ignores a document without a viewport declaration", () => {
    expectNoViolations(metaViewport, "<html><head></head><body></body></html>");
  });

  it("accepts an initial scale of one without a zoom limit", () => {
    expectNoViolations(
      metaViewport,
      '<head><meta name="viewport" content="width=device-width, initial-scale=1"></head>',
    );
  });

  it("reports user-scalable=no and suggests removing the restriction", () => {
    const [violation] = expectViolations(
      metaViewport,
      '<head><meta name="viewport" content="user-scalable=no"></head>',
      {
        targets: ["head > meta"],
        ruleId: RULE_ID,
        impact: "critical",
        messageMatches: /user-scalable/,
      },
    );
    expect(violation.fix).toMatchObject({
      type: "suggest",
      suggestion: expect.stringContaining("user-scalable=no"),
    });
  });

  it("accepts user-scalable=yes", () => {
    expectNoViolations(
      metaViewport,
      '<head><meta name="viewport" content="user-scalable=yes"></head>',
    );
  });

  it("reports user-scalable=0", () => {
    expectViolations(
      metaViewport,
      '<head><meta name="viewport" content="user-scalable=0"></head>',
      {
        targets: ["head > meta"],
      },
    );
  });

  it("reports a fractional user-scalable value among other directives", () => {
    expectViolations(
      metaViewport,
      '<head><meta name="viewport" content="width=device-width, USER-SCALABLE = 0.5"></head>',
      { targets: ["head > meta"], messageMatches: /0\.5/ },
    );
  });

  it("accepts user-scalable=1", () => {
    expectNoViolations(
      metaViewport,
      '<head><meta name="viewport" content="width=device-width, USER-SCALABLE = 1"></head>',
    );
  });

  it("reports a maximum scale below 200% zoom", () => {
    expectViolations(
      metaViewport,
      '<head><meta name="viewport" content="maximum-scale=1.5"></head>',
      { targets: ["head > meta"], impact: "critical", messageMatches: /maximum-scale/ },
    );
  });

  it("accepts a maximum scale of exactly 200% zoom", () => {
    expectNoViolations(
      metaViewport,
      '<head><meta name="viewport" content="maximum-scale=2"></head>',
    );
  });

  it("ignores a prefixed user-scalable directive", () => {
    expectNoViolations(
      metaViewport,
      '<head><meta name="viewport" content="x-user-scalable=no"></head>',
    );
  });

  it("ignores a prefixed maximum-scale directive", () => {
    expectNoViolations(
      metaViewport,
      '<head><meta name="viewport" content="width=device-width, x-maximum-scale=1"></head>',
    );
  });

  it("reports the real scaling restriction after an unrelated directive", () => {
    expectViolations(
      metaViewport,
      '<head><meta name="viewport" content="x-user-scalable=yes,user-scalable=no"></head>',
      { targets: ["head > meta"], messageMatches: /user-scalable=no/ },
    );
  });
});
