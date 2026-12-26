import { expect, it } from "vitest";
import { createChunkedAudit, runAudit, runAuditAsync } from "../rules";
import { setContent } from "./vitest-browser-helpers";

it.each([true, false])(
  "preserves contrast order, slots, controls and target identity with includeShadowDom=%s",
  async (includeShadowDom) => {
    setContent(`
    <main><section><span style="color:#aaa">Assigned</span><span slot="missing">Hidden</span></section>
    <select style="color:#aaa;background:white"><option>Home</option></select>
    <input style="color:#aaa;background:white" value="Search"></main>
  `);
    const shadow = document.querySelector("section")!.attachShadow({ mode: "open" });
    shadow.innerHTML =
      '<p style="color:#aaa">Before</p><slot></slot><p style="color:#aaa">After</p>';
    const options = { includeShadowDom, includeAAA: true, componentMode: true };
    const expected = runAudit(document, options);
    const audit = createChunkedAudit(document, options);
    for (let n = 0; audit.processChunk(0); n++) expect(n).toBeLessThan(200);
    const asyncResult = await runAuditAsync(document, { ...options, budgetMs: 0.1 });
    expect(asyncResult.skippedRules).toEqual([]);
    expect(asyncResult).toEqual({ ...expected, timestamp: expect.any(Number) });
    expect(audit.getViolations()).toEqual(expected.violations);
    for (const [index, violation] of expected.violations.entries()) {
      expect(asyncResult.violations[index].element).toBe(violation.element);
      expect(audit.getViolations()[index].element).toBe(violation.element);
    }
    const targets = asyncResult.violations
      .filter((v) => v.ruleId === "distinguishable/color-contrast")
      .map((v) => v.element);
    expect(targets).toEqual([
      ...(includeShadowDom ? [shadow.firstElementChild] : []),
      document.querySelector("span"),
      ...(includeShadowDom ? [shadow.lastElementChild] : []),
      document.querySelector("select"),
      document.querySelector("input"),
    ]);
  },
);
