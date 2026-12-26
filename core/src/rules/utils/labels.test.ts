import { describe, expect, it, vi } from "vitest";
import { completeChunkedAudit, makeDoc } from "../../test-helpers";
import { createChunkedAudit } from "../index";
import { createAuditScope } from "./audit-cache";
import { explicitLabels, findExplicitLabel } from "./labels";

describe("explicit labels", () => {
  it("collects labels once across rules and chunks and picks up edits in a new audit", () => {
    const doc = makeDoc(
      '<label for="name">Name</label><input id="name"><label for="city">City</label><input id="city">',
    );
    const queries = vi.spyOn(doc, "querySelectorAll");
    const audit = () => completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }));
    expect(audit()).toEqual({ violations: [], skippedRules: [] });
    expect(queries.mock.calls.filter(([selector]) => selector.startsWith("label[for"))).toEqual([
      ["label[for]"],
    ]);

    doc.querySelector("label")!.htmlFor = "city";
    const { violations, skippedRules } = audit();
    expect(skippedRules).toEqual([]);
    expect(violations.map(({ ruleId, selector }) => [ruleId, selector])).toEqual([
      ["labels-and-names/form-label", "#name"],
      ["labels-and-names/multiple-labels", "#city"],
    ]);
  });

  it("matches exact IDs in document order without sharing labels across documents", () => {
    const doc = makeDoc(`<label for="field:1 ">Extra space</label>
      <label for="Field:1">Different case</label>
      <label for="field:1">First</label><label for="field:1">Second</label>
      <input id="field:1">`);
    const other = makeDoc('<input id="field:1">');
    const audit = createAuditScope();
    expect(audit(() => findExplicitLabel(doc.querySelector("input")!)?.textContent)).toBe("First");
    expect(audit(() => explicitLabels(doc, "field:1"))).toHaveLength(2);
    expect(audit(() => findExplicitLabel(other.querySelector("input")!))).toBeNull();
  });
});
