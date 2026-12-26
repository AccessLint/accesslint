import { describe, expect, it } from "vitest";
import { duplicateIdAria } from "./duplicate-id-aria";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/duplicate-id-aria";

function expectDuplicates(html: string, targets: string[]) {
  return expectViolations(duplicateIdAria, html, { targets, ruleId: RULE_ID, impact: "critical" });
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

  it("reports a duplicate label ID when the first label has display:none", () => {
    expectDuplicates(
      `<span id="label" style="display:none">Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
      ["span.current"],
    );
  });

  it("accepts a distinct ID for the first label with display:none", () => {
    expectNoViolations(
      duplicateIdAria,
      `<span id="old" style="display:none">Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
    );
  });

  it("reports a duplicate label ID when the first label has the hidden attribute", () => {
    expectDuplicates(
      `<span id="label" hidden>Old username</span><span id="label" class="current">Email address</span>
      <input aria-labelledby="label">`,
      ["span.current"],
    );
  });

  it("identifies the second of two identical labels in repeated containers", () => {
    expectDuplicates(
      `<div id="row"><span id="label">Name</span></div>
      <div id="row"><span id="label">Name</span></div>
      <input aria-labelledby="label">`,
      ["div + div > span"],
    );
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
