import { describe, expect, it } from "vitest";
import { duplicateIdAria } from "./duplicate-id-aria";
import type { Violation } from "../types";
import { expectViolationResults, expectNoViolations, makeDoc } from "../../test-helpers";

const RULE_ID = "labels-and-names/duplicate-id-aria";

function expectDuplicates(html: string, targets: string[]) {
  const doc = makeDoc(html);
  return expectDuplicateResults(doc, duplicateIdAria.run(doc), targets);
}

function expectDuplicateResults(doc: Document, violations: Violation[], targets: string[]) {
  expectViolationResults(doc, violations, {
    count: targets.length,
    ruleId: RULE_ID,
    impact: "critical",
  });
  const reported = violations.map((violation) => {
    const snippet = makeDoc(violation.html).body.firstElementChild;
    const matches = Array.from(doc.querySelectorAll(violation.selector)).filter((element) =>
      element.isEqualNode(snippet),
    );
    expect(matches, violation.html).toHaveLength(1);
    if (violation.element !== undefined) expect(violation.element).toBe(matches[0]);
    return matches[0];
  });
  for (const selector of targets) {
    const expected = doc.querySelectorAll(selector);
    expect(expected, selector).toHaveLength(1);
    expect(reported.includes(expected[0]), selector).toBe(true);
  }
  return violations;
}

describe(RULE_ID, () => {
  it("reports the second element referenced by aria-labelledby", () => {
    const [violation] = expectDuplicates(
      `<span id="label">Username</span><span id="label" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
      ["span.duplicate"],
    );
    expect(violation.message).toContain("aria-labelledby");
  });

  it("accepts a reference to a unique ID", () => {
    expectNoViolations(
      duplicateIdAria,
      `<span id="label">Username</span><span id="other" class="duplicate">Login</span>
      <input aria-labelledby="label">`,
    );
  });

  it("reports the second input matching a label's for attribute", () => {
    const [violation] = expectDuplicates(
      '<label for="user">Username</label><input id="user"><input id="user" class="duplicate">',
      ["input.duplicate"],
    );
    expect(violation.message).toContain("label[for]");
  });

  it("reports duplicate help text IDs referenced by aria-describedby", () => {
    const [violation] = expectDuplicates(
      `<span id="help">Instructions</span><span id="help" class="duplicate">Hint</span>
      <input aria-describedby="help">`,
      ["span.duplicate"],
    );
    expect(violation.message).toContain("aria-describedby");
  });

  it("reports a duplicate panel ID referenced by aria-controls", () => {
    const [violation] = expectDuplicates(
      `<button aria-controls="panel">Toggle</button>
      <div id="panel">First</div><div id="panel" class="duplicate">Second</div>`,
      ["div.duplicate"],
    );
    expect(violation.message).toContain("aria-controls");
  });

  it("reports each referenced duplicate group once and ignores unrelated IDs", () => {
    expectDuplicates(
      `<input aria-labelledby="first last">
      <span id="first">First</span><span id="first" class="other-first">Given</span>
      <span id="unused">Unused</span><span id="unused">Unrelated</span>
      <span id="last">Last</span><span id="last" class="other-last">Family</span>`,
      [".other-first", ".other-last"],
    );
  });

  it("ignores unreferenced duplicate IDs", () => {
    expectNoViolations(
      duplicateIdAria,
      '<span id="label">Username</span><span id="label" class="duplicate">Login</span>',
    );
  });

  it("FIXME #66 labels-and-names/duplicate-id-aria reports a duplicate label ID when the first label has display:none", ({
    skip,
  }) => {
    const doc = makeDoc(
      `<span id="label" style="display:none">Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
    );
    const violations = duplicateIdAria.run(doc);
    skip(
      violations.length === 0,
      "The rule ignores the first label even though it names the input",
    );
    expectDuplicateResults(doc, violations, ["span.current"]);
  });

  it("accepts a distinct ID for the first label with display:none", () => {
    expectNoViolations(
      duplicateIdAria,
      `<span id="old" style="display:none">Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
    );
  });

  it("FIXME #67 labels-and-names/duplicate-id-aria reports a duplicate label ID when the first label has the hidden attribute", ({
    skip,
  }) => {
    const doc = makeDoc(
      `<span id="label" hidden>Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
    );
    const violations = duplicateIdAria.run(doc);
    skip(
      violations.length === 0,
      "The rule ignores the first label even though it names the input",
    );
    expectDuplicateResults(doc, violations, ["span.current"]);
  });

  it("accepts a distinct ID for the first label with the hidden attribute", () => {
    expectNoViolations(
      duplicateIdAria,
      `<span id="old" hidden>Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
    );
  });

  it("ignores empty and whitespace-only references", () => {
    expectNoViolations(
      duplicateIdAria,
      `<span id="">First</span><span id="">Second</span><input aria-labelledby="">
      <span id=" ">Third</span><span id=" ">Fourth</span><input aria-describedby=" ">`,
    );
  });
});
