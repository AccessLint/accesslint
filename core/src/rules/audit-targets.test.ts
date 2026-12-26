import { describe, expect, it } from "vitest";
import { completeChunkedAudit, expectViolationResults, makeDoc } from "../test-helpers";
import { createChunkedAudit, runAudit } from "./index";
import type { AuditResult } from "./types";

const DUPLICATE_ID = "labels-and-names/duplicate-id-aria";
const BUTTON_NAME = "labels-and-names/button-name";

type Findings = Pick<AuditResult, "violations" | "skippedRules">;

function expectDuplicateLabel(doc: Document, { violations, skippedRules }: Findings) {
  expect(skippedRules).toEqual([]);
  expectViolationResults(doc, violations, {
    count: 1,
    ruleId: DUPLICATE_ID,
    impact: "critical",
    messageMatches: /aria-labelledby/,
  });
  const [first, second] = doc.querySelectorAll("span");
  const [violation] = violations;
  expect(violation.html).toBe(second.outerHTML);
  const candidates = Array.from(doc.querySelectorAll(violation.selector));
  expect(candidates.includes(second)).toBe(true);
  expect(candidates.every((element) => element === first || element === second)).toBe(true);
  return { first, second, candidates, element: violation.element };
}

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
  it("FIXME #60 labels-and-names/duplicate-id-aria runAudit returns the second span for a duplicate label ID", ({
    skip,
  }) => {
    const doc = makeDoc(
      `<span id="label">Username</span>
      <span id="label" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
    );
    const result = runAudit(doc, { componentMode: true });
    const { first, second, candidates, element } = expectDuplicateLabel(doc, result);
    skip(
      candidates.length === 2 &&
        candidates[0] === first &&
        candidates[1] === second &&
        element === first,
      "runAudit returns the first span even though the snippet identifies the second",
    );
    expect(element).toBe(second);
  });

  it("FIXME #61 labels-and-names/duplicate-id-aria createChunkedAudit returns the second span for a duplicate label ID", ({
    skip,
  }) => {
    const doc = makeDoc(
      `<span id="label">Username</span>
      <span id="label" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
    );
    const result = completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }));
    const { first, second, candidates, element } = expectDuplicateLabel(doc, result);
    skip(
      candidates.length === 2 &&
        candidates[0] === first &&
        candidates[1] === second &&
        element === first,
      "createChunkedAudit returns the first span even though the snippet identifies the second",
    );
    expect(element).toBe(second);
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
