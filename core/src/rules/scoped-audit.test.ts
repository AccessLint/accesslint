import { describe, expect, it } from "vitest";
import { completeChunkedAudit, makeDoc } from "../test-helpers";
import { defineElementRule } from "./define-rule";
import { createChunkedAudit, rules, runAudit, runAuditAsync } from "./index";
import type { Rule } from "./types";

const disabledRules = rules.map((rule) => rule.id);

describe("scoped audits", () => {
  it("rejects a root from a different document", () => {
    const doc = makeDoc("<button></button>");
    const root = makeDoc("<section></section>").body;
    expect(() => runAudit(doc, { root })).toThrow(TypeError);
  });

  it("checks the root and matching descendants in order without visiting siblings", () => {
    const doc = makeDoc(
      '<div id="before"></div><div id="root"><div id="child"></div></div><div id="after"></div>',
    );
    const root = doc.getElementById("root")!;
    const visited: string[] = [];
    const probe = defineElementRule({
      id: "test/visit",
      selector: "div",
      level: "A",
      wcag: [],
      description: "Record candidates",
      check(element, owner) {
        expect(owner).toBe(doc);
        visited.push(element.id);
        return { impact: "minor", message: "Found div" };
      },
    });
    const options = { root, disabledRules, additionalRules: [probe] };
    const result = runAudit(doc, options);
    expect(result.skippedRules).toEqual([]);
    expect(visited).toEqual(["root", "child"]);
    visited.length = 0;
    const chunked = completeChunkedAudit(createChunkedAudit(doc, options));
    expect(chunked.violations).toEqual(result.violations);
    expect(visited).toEqual(["root", "child"]);
  });

  it("matches a filtered document audit while resolving external names and duplicate IDs", async () => {
    const doc = makeDoc(`
      <span id="name">Save</span><span id="label">Username</span>
      <button id="outside"></button>
      <section>
        <button aria-labelledby="name"></button>
        <button id="inside"></button>
        <span id="label" class="duplicate">Login</span>
      </section>
      <input aria-labelledby="label">
    `);
    const root = doc.querySelector("section")!;
    const options = { componentMode: true, root };
    const full = runAudit(doc, { componentMode: true });
    const expected = full.violations.filter(({ element }) => element && root.contains(element));
    expect(expected.map((v) => v.ruleId).sort()).toEqual([
      "labels-and-names/button-name",
      "labels-and-names/duplicate-id-aria",
    ]);
    for (const result of [
      runAudit(doc, options),
      completeChunkedAudit(createChunkedAudit(doc, options)),
      await runAuditAsync(doc, options),
    ]) {
      expect(result.skippedRules).toEqual([]);
      expect(result.violations).toEqual(expected);
    }
  });

  it("resolves selector-only findings before filtering custom rules", () => {
    const doc = makeDoc('<button id="out"></button><button id="in"></button>');
    const root = doc.getElementById("in")!;
    const custom: Rule = {
      id: "test/custom",
      category: "test",
      level: "A",
      wcag: [],
      description: "Return findings without element references",
      run: () =>
        ["#out", "#in", "#missing"].map((selector) => ({
          ruleId: "test/custom",
          selector,
          html: "",
          impact: "minor",
          message: "Custom finding",
        })),
    };
    const result = runAudit(doc, { root, disabledRules, additionalRules: [custom] });
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].element).toBe(root);
  });
});
