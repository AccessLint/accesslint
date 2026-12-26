import { describe, expect, it } from "vitest";
import { makeDoc } from "../test-helpers";
import { presentationRoleConflict } from "./aria/presentation-role-conflict";
import { defineElementRule } from "./define-rule";
import { compileDeclarativeRule } from "./engine";
import { createChunkedAudit, rules, runAudit } from "./index";
import { nestedInteractive } from "./keyboard-accessible/nested-interactive";
import { imgAlt } from "./text-alternatives/img-alt";
import type { Rule } from "./types";

const disabledRules = rules.map((rule) => rule.id);
const noImages = compileDeclarativeRule({
  id: "test/no-images",
  selector: "img",
  check: { type: "selector-exists" },
  level: "A",
  wcag: [],
  impact: "minor",
  message: "Unexpected image",
  description: "Disallow images",
});

function expectResumption(rule: Rule, html: string, ids: string[]) {
  const doc = makeDoc(html);
  const options = { disabledRules, additionalRules: [rule] };
  const expected = runAudit(doc, options);
  const audit = createChunkedAudit(doc, options);
  let pauses = 0;
  while (audit.processChunk(0)) {
    expect(++pauses).toBeLessThan(256);
    expect(audit.getViolations()).toEqual([]);
  }
  expect(pauses).toBeGreaterThan(1);
  expect(audit.getSkippedRules()).toEqual([]);
  const findings = audit.getViolations();
  expect(findings).toEqual(expected.violations);
  expect(findings).toHaveLength(ids.length);
  ids.forEach((id, index) => expect(findings[index].element).toBe(doc.getElementById(id)));
}

describe("resumable element checks", () => {
  it("retains nested interactive ancestors across a long gap and pops them for siblings", () => {
    expectResumption(
      nestedInteractive,
      `<a href="/"><button id="first"></button>${"<i></i>".repeat(80)}
        <span><input id="last"></span></a><button id="sibling"></button>`,
      ["first", "last"],
    );
  });

  it.each([imgAlt, noImages])("resumes $id across hidden matches", (rule) => {
    expectResumption(
      rule,
      `<img id="first">${'<img aria-hidden="true">'.repeat(80)}<img id="last">`,
      ["first", "last"],
    );
  });

  it("keeps explicit findings private until the implicit presentation pass finishes", () => {
    expectResumption(
      presentationRoleConflict,
      `<img id="implicit" alt="" tabindex="0">${'<img alt="">'.repeat(80)}
        <button id="explicit" role="none">Save</button>`,
      ["explicit", "implicit"],
    );
  });

  it("discards a failed rule's pending findings and continues with the next rule", () => {
    let visited = 0;
    const failing = defineElementRule({
      id: "test/failing",
      selector: "span",
      wcag: [],
      level: "A",
      description: "Fail on the last element",
      check(element) {
        visited++;
        if (element.id === "last") throw new Error("late failure");
        return { impact: "minor", message: "Pending" };
      },
    });
    const doc = makeDoc(`${"<span></span>".repeat(80)}<span id="last"></span><img>`);
    const audit = createChunkedAudit(doc, { disabledRules, additionalRules: [failing, imgAlt] });
    expect(audit.processChunk(0)).toBe(true);
    if (!visited) expect(audit.processChunk(0)).toBe(true);
    expect(visited).toBeGreaterThan(0);
    expect(visited).toBeLessThan(81);
    expect(audit.getViolations()).toEqual([]);
    expect(audit.processChunk(Infinity)).toBe(false);
    expect(visited).toBe(81);
    expect(audit.getSkippedRules()).toEqual([{ ruleId: failing.id, error: "late failure" }]);
    expect(audit.getViolations()).toEqual(imgAlt.run(doc));
  });
});
