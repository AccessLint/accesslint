import { expect } from "vitest";
import type { ChunkedAudit } from "./rules";
import type { Rule, Violation } from "./rules/types";

export function makeDoc(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

export function completeChunkedAudit(audit: ChunkedAudit) {
  let pending = true;
  while (pending) pending = audit.processChunk(0);
  return { violations: audit.getViolations(), skippedRules: audit.getSkippedRules() };
}

export type ExpectViolationsOptions = {
  ruleId?: string;
  impact?: Violation["impact"];
  messageMatches?: RegExp;
  contextMatches?: RegExp;
} & (
  | { count: number; selectorIncludes?: string | string[]; targets?: never }
  | { targets: readonly string[]; count?: never; selectorIncludes?: never }
);

function uniqueTarget(doc: Document, selector: string): Element {
  const frame = doc.defaultView?.frameElement;
  const boundary = " >>>iframe> ";
  const index = selector.lastIndexOf(boundary);
  if (frame && index !== -1) {
    expect(uniqueTarget(frame.ownerDocument, selector.slice(0, index))).toBe(frame);
    selector = selector.slice(index + boundary.length);
  }
  const matches = doc.querySelectorAll(selector);
  expect(matches, `Expected one fixture element matching "${selector}"`).toHaveLength(1);
  return matches[0];
}

/**
 * Run a rule against `html` and assert on the resulting violations.
 *
 * Passing `count: 0` (or omitting `count`) asserts no violations. Any other
 * option asserts on the first violation's shape; pass `selectorIncludes` as
 * an array to assert one match per selector substring in order.
 */
export function expectViolations(
  rule: Rule,
  fixture: string | Document,
  options: ExpectViolationsOptions,
): Violation[] {
  const doc = typeof fixture === "string" ? makeDoc(fixture) : fixture;
  const violations = rule.run(doc);
  expectViolationResults(doc, violations, { ...options, ruleId: options.ruleId ?? rule.id });
  return violations;
}

export function expectViolationResults(
  doc: Document,
  violations: readonly Violation[],
  options: ExpectViolationsOptions & { ruleId: string },
): void {
  const { ruleId, impact, selectorIncludes, messageMatches, contextMatches } = options;
  const count = options.targets === undefined ? options.count : options.targets.length;
  const expected = options.targets?.length
    ? `findings on ${options.targets.join(", ")}`
    : `${count} finding${count === 1 ? "" : "s"}`;
  const detail = violations.map((v) => `${v.selector} — ${v.message}`).join("; ");
  expect(violations, `${ruleId} expected ${expected}, received ${detail || "none"}`).toHaveLength(
    count,
  );

  const remaining = options.targets?.map((selector) => uniqueTarget(doc, selector));
  for (const violation of violations) {
    expect(violation.ruleId).toBe(ruleId);
    if (!remaining) continue;
    const target = uniqueTarget(doc, violation.selector);
    if (violation.element !== undefined) {
      expect(violation.element, violation.selector).toBe(target);
    }
    const index = remaining.indexOf(target);
    expect(index, `Unexpected violation at ${violation.selector}`).toBeGreaterThanOrEqual(0);
    remaining.splice(index, 1);
  }

  if (violations.length === 0) return;

  const first = violations[0];
  if (impact !== undefined) expect(first.impact).toBe(impact);
  if (messageMatches !== undefined) expect(first.message).toMatch(messageMatches);
  if (contextMatches !== undefined) expect(first.context ?? "").toMatch(contextMatches);

  if (selectorIncludes !== undefined) {
    const needles = Array.isArray(selectorIncludes) ? selectorIncludes : [selectorIncludes];
    for (const needle of needles) {
      expect(
        violations.some((v) => v.selector?.includes(needle)),
        `expected a violation whose selector includes "${needle}"; got: ${violations.map((v) => v.selector).join(", ")}`,
      ).toBe(true);
    }
  }
}

/** Shorthand: assert the rule produces no violations for `html`. */
export function expectNoViolations(rule: Rule, fixture: string | Document): void {
  expectViolations(rule, fixture, { count: 0 });
}
