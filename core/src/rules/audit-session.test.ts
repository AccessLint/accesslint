import { describe, expect, it, vi } from "vitest";
import { makeDoc } from "../test-helpers";
import { clearAllCaches, createChunkedAudit, rules, runAudit } from "./index";
import type { Rule } from "./types";
import { getAccessibleName, isComputedHidden } from "./utils/aria";

const disabledRules = rules.map((rule) => rule.id);

function probe(read: (doc: Document) => void): Rule {
  return {
    id: "test/probe",
    category: "test",
    level: "A",
    wcag: [],
    description: "Inspect the current document",
    run(doc) {
      read(doc);
      return [];
    },
  };
}

describe("audit sessions", () => {
  it("reuses ancestor visibility across chunks without sharing it with interleaved audits", () => {
    const doc = makeDoc("<section><button>Save</button><button>Cancel</button></section>");
    const parent = doc.querySelector("section")!;
    const [save, cancel] = doc.querySelectorAll("button");
    const styles = vi.spyOn(doc.defaultView!, "getComputedStyle");
    const seen: boolean[] = [];
    const options = {
      disabledRules,
      additionalRules: [save, cancel].map((button) =>
        probe(() => seen.push(isComputedHidden(button))),
      ),
    };

    try {
      const first = createChunkedAudit(doc, options);
      expect(first.processChunk(0)).toBe(true);
      const second = createChunkedAudit(doc, options);
      expect(second.processChunk(0)).toBe(true);
      clearAllCaches();
      expect(first.processChunk(0)).toBe(false);
      expect(second.processChunk(0)).toBe(false);
      expect(styles.mock.calls.filter(([element]) => element === parent)).toHaveLength(2);
      expect(seen).toEqual([false, false, false, false]);
    } finally {
      styles.mockRestore();
    }
  });

  it("restores the outer cache after a nested audit and refreshes names in later audits", () => {
    const doc = makeDoc("<button>Save</button>");
    const button = doc.querySelector("button")!;
    const reads = vi.spyOn(button, "getAttribute");
    const names: string[] = [];
    const readName = probe(() => names.push(getAccessibleName(button)));
    const nested = probe(() => {
      runAudit(doc, { disabledRules, additionalRules: [readName] });
    });

    const result = runAudit(doc, { disabledRules, additionalRules: [readName, nested, readName] });
    expect(result.skippedRules).toEqual([]);
    expect(reads.mock.calls.filter(([name]) => name === "aria-label")).toHaveLength(2);
    reads.mockRestore();
    button.textContent = "Publish";
    runAudit(doc, { disabledRules, additionalRules: [readName] });
    expect(names).toEqual(["Save", "Save", "Save", "Publish"]);
  });
});
