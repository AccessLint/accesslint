import { afterEach, describe, expect, it, vi } from "vitest";
import { makeDoc } from "../test-helpers";
import { ariaProhibitedAttr } from "./aria/aria-prohibited-attr";
import { ariaValidAttr } from "./aria/aria-valid-attr";
import { ariaValidAttrValue } from "./aria/aria-valid-attr-value";
import { createChunkedAudit, rules, runAudit, runAuditAsync } from "./index";
import type { Rule } from "./types";

const consumers = [ariaValidAttr, ariaValidAttrValue, ariaProhibitedAttr];
const invalid = '<div aria-labl="Typo" aria-level="bad" aria-label="Name"></div>';

function only(...enabled: Rule[]) {
  return { disabledRules: rules.filter((rule) => !enabled.includes(rule)).map((rule) => rule.id) };
}

afterEach(() => vi.restoreAllMocks());

describe("resumable ARIA attribute scan", () => {
  it.each(consumers)("pauses across sparse markup with only $id enabled", (rule) => {
    const doc = makeDoc("<i></i>".repeat(100) + invalid);
    const target = doc.querySelector("div")!;
    const reads = vi.spyOn(target, "attributes", "get");
    const audit = createChunkedAudit(doc, only(rule));
    expect(audit.processChunk(0)).toBe(true);
    expect(audit.processChunk(0)).toBe(true);
    expect(reads).not.toHaveBeenCalled();
    expect(audit.processChunk(Infinity)).toBe(false);
    expect(audit.getSkippedRules()).toEqual([]);
    expect(audit.getViolations()).toHaveLength(1);
    expect(audit.getViolations()[0].ruleId).toBe(rule.id);
    expect(audit.getViolations()[0].element).toBe(target);
  });

  it("scans once and publishes complete rule groups in order across pauses", () => {
    const doc = makeDoc(invalid.repeat(8));
    const options = only(...consumers);
    const expected = runAudit(doc, options).violations;
    const reads = vi.spyOn(doc.body, "attributes", "get");
    const audit = createChunkedAudit(doc, options);
    const counts = [];
    while (audit.processChunk(0)) {
      counts.push(audit.getViolations().length);
      expect(counts.length).toBeLessThan(64);
    }
    expect(new Set(counts)).toEqual(new Set([0, 8, 16]));
    expect(reads).toHaveBeenCalledOnce();
    expect(audit.getSkippedRules()).toEqual([]);
    const findings = audit.getViolations();
    expect(findings).toHaveLength(24);
    expect(findings).toEqual(expected);
    findings.forEach((finding, index) =>
      expect(finding.element).toBe(doc.body.children[index % 8]),
    );
  });

  it("stops scanning on abort and starts the next audit with fresh results", async () => {
    const doc = makeDoc(invalid.repeat(3));
    const options = only(...consumers);
    const reads = vi.spyOn(doc.body.lastElementChild!, "attributes", "get");
    let time = 0;
    vi.spyOn(performance, "now").mockImplementation(() => ++time);
    const controller = new AbortController();
    const pending = runAuditAsync(doc, { ...options, budgetMs: 1, signal: controller.signal });
    controller.abort("superseded");
    await expect(pending).rejects.toBe("superseded");
    expect(reads).not.toHaveBeenCalled();

    doc.body.firstElementChild!.remove();
    const result = await runAuditAsync(doc, options);
    expect(result.skippedRules).toEqual([]);
    expect(result.violations).toHaveLength(6);
    expect(reads).toHaveBeenCalledOnce();
  });

  it("discards an interrupted scan that fails and retries for the next consumer", () => {
    const doc = makeDoc(invalid + "<i></i>".repeat(80) + invalid);
    const audit = createChunkedAudit(doc, only(...consumers));
    expect(audit.processChunk(0)).toBe(true);
    vi.spyOn(doc.body.lastElementChild!, "attributes", "get").mockImplementationOnce(() => {
      throw new Error("late failure");
    });
    expect(audit.processChunk(Infinity)).toBe(false);
    expect(audit.getSkippedRules()).toEqual([{ ruleId: ariaValidAttr.id, error: "late failure" }]);
    expect(audit.getViolations()).toEqual([
      ...ariaValidAttrValue.run(doc),
      ...ariaProhibitedAttr.run(doc),
    ]);
  });
});
