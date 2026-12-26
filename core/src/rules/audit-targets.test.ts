import { describe, expect, it } from "vitest";
import { completeChunkedAudit, expectViolationResults, makeDoc } from "../test-helpers";
import { createChunkedAudit, runAudit } from "./index";
import type { AuditResult } from "./types";

const DUPLICATE_ID = "labels-and-names/duplicate-id-aria";
const BUTTON_NAME = "labels-and-names/button-name";

type Findings = Pick<AuditResult, "violations" | "skippedRules">;

function expectTarget(
  doc: Document,
  { violations, skippedRules }: Findings,
  ruleId: string,
  target: string,
) {
  expect(skippedRules).toEqual([]);
  expectViolationResults(doc, violations, { targets: [target], ruleId, impact: "critical" });
  const expected = doc.querySelector(target)!;
  expect(violations[0].html).toBe(expected.outerHTML);
  expect(violations[0].element).toBe(expected);
}

describe("audit target identity", () => {
  it("runAudit returns the second span for a duplicate label ID", () => {
    const doc = makeDoc(
      `<span id="label">Username</span>
      <span id="label" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
    );
    expectTarget(doc, runAudit(doc, { componentMode: true }), DUPLICATE_ID, "span.duplicate");
  });

  it("createChunkedAudit returns the second span for a duplicate label ID", () => {
    const doc = makeDoc(
      `<span id="label">Username</span>
      <span id="label" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
    );
    const result = completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }));
    expectTarget(doc, result, DUPLICATE_ID, "span.duplicate");
  });

  it("both audits clear the duplicate label finding when only the second ID changes", () => {
    const doc = makeDoc(
      `<span id="label">Username</span>
      <span id="other" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
    );
    expect(runAudit(doc, { componentMode: true })).toMatchObject({
      violations: [],
      skippedRules: [],
    });
    expect(completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }))).toEqual({
      violations: [],
      skippedRules: [],
    });
  });

  it("both audits identify the second span when the duplicate ID is generated", () => {
    const doc = makeDoc(
      `<span id=":r1:">Username</span>
      <span id=":r1:" class="duplicate">Login</span>
      <input aria-labelledby=":r1:">`,
    );
    expectTarget(doc, runAudit(doc, { componentMode: true }), DUPLICATE_ID, "span.duplicate");
    expectTarget(
      doc,
      completeChunkedAudit(createChunkedAudit(doc, { componentMode: true })),
      DUPLICATE_ID,
      "span.duplicate",
    );
  });

  it("both audits identify the unnamed sibling when two buttons share a name attribute", () => {
    const doc = makeDoc('<button name="submit">Submit</button><button name="submit"></button>');
    expectTarget(doc, runAudit(doc, { componentMode: true }), BUTTON_NAME, "button + button");
    expectTarget(
      doc,
      completeChunkedAudit(createChunkedAudit(doc, { componentMode: true })),
      BUTTON_NAME,
      "button + button",
    );
  });

  it("both audits identify the unnamed button when its ID needs CSS escaping", () => {
    const doc = makeDoc(
      '<button id="send:button">Submit</button><button id="cancel:button"></button>',
    );
    expectTarget(doc, runAudit(doc, { componentMode: true }), BUTTON_NAME, '[id="cancel:button"]');
    expectTarget(
      doc,
      completeChunkedAudit(createChunkedAudit(doc, { componentMode: true })),
      BUTTON_NAME,
      '[id="cancel:button"]',
    );
  });
});
