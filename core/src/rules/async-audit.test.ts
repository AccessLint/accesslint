import { afterEach, describe, expect, it, vi } from "vitest";
import { registerLocale } from "../i18n/registry";
import { makeDoc } from "../test-helpers";
import { colorContrast } from "./distinguishable/color-contrast";
import { colorContrastEnhanced } from "./distinguishable/color-contrast-enhanced";
import { createChunkedAudit, rules, runAudit, runAuditAsync } from "./index";
import type { Rule } from "./types";

const disabledRules = rules.map((rule) => rule.id);
const onlyContrast = { disabledRules, additionalRules: [colorContrast] };
const caption = '<p style="color:#aaa;background:white">First <span></span>last</p>';

function custom(run: Rule["run"]): Rule {
  return { ...colorContrast, run };
}

function advanceClock() {
  let time = 0;
  vi.spyOn(performance, "now").mockImplementation(() => ++time);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("resumable contrast", () => {
  it("pauses during traversal before any text and finishes the same rule with an infinite budget", () => {
    const doc = makeDoc("<i></i>".repeat(100) + caption);
    const audit = createChunkedAudit(doc, onlyContrast);
    expect(audit.processChunk(0)).toBe(true);
    expect(audit.getViolations()).toEqual([]);
    expect(audit.processChunk(0)).toBe(true);
    const clock = vi.spyOn(performance, "now");
    expect(audit.processChunk(Infinity)).toBe(false);
    expect(clock).not.toHaveBeenCalled();
    expect(audit.getViolations()).toEqual(colorContrast.run(doc));
    expect(audit.getViolations()).toHaveLength(1);
  });

  it("publishes only complete rules and keeps duplicate suppression across pauses", () => {
    const doc = makeDoc(caption.repeat(3));
    const audit = createChunkedAudit(doc, {
      disabledRules,
      additionalRules: [colorContrast, colorContrastEnhanced],
    });
    const counts = [];
    for (let i = 0; i < 30 && audit.processChunk(0); i++) counts.push(audit.getViolations().length);
    expect(new Set(counts)).toEqual(new Set([0, 3]));
    expect(audit.getViolations()).toEqual([
      ...colorContrast.run(doc),
      ...colorContrastEnhanced.run(doc),
    ]);
    expect(audit.getViolations()).toHaveLength(6);
    expect(audit.getSkippedRules()).toEqual([]);
  });

  it("discards partial findings after a late error and runs a custom rule with the same ID once", () => {
    const doc = makeDoc(caption.repeat(2));
    const run = vi.fn(() => []);
    const audit = createChunkedAudit(doc, {
      disabledRules,
      additionalRules: [colorContrast, custom(run)],
    });
    expect(audit.processChunk(0)).toBe(true);
    vi.spyOn(doc.querySelectorAll("p")[1], "closest").mockImplementation(() => {
      throw new Error("late");
    });
    expect(audit.processChunk(Infinity)).toBe(false);
    expect(audit.getSkippedRules()).toEqual([{ ruleId: colorContrast.id, error: "late" }]);
    expect(audit.getViolations()).toEqual([]);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("runAuditAsync", () => {
  it.each([NaN, Infinity, 0, -1])("rejects an invalid budget of %s", async (budgetMs) => {
    await expect(runAuditAsync(makeDoc(""), { budgetMs })).rejects.toThrow(RangeError);
  });

  it("completes a small audit immediately without scheduling a continuation", async () => {
    const run = vi.fn(() => []);
    const schedule = vi.fn();
    vi.stubGlobal("scheduler", { yield: schedule });
    const result = runAuditAsync(makeDoc(""), { disabledRules, additionalRules: [custom(run)] });
    expect(run).toHaveBeenCalledOnce();
    expect((await result).ruleCount).toBe(1);
    expect(schedule).not.toHaveBeenCalled();
  });

  it("isolates overlapping localized audits, preserving metadata, skips and element identity", async () => {
    const doc = makeDoc(caption.repeat(4));
    registerLocale("async-test", {
      [colorContrast.id]: {
        description: "Contrast",
        messages: {
          "Insufficient color contrast ratio of {0}:1 (required {1}:1).": "Contrast {0}/{1}",
        },
      },
    });
    const options = {
      disabledRules,
      locale: "async-test",
      additionalRules: [
        colorContrast,
        custom(() => {
          throw new Error("skip");
        }),
        custom(() => [
          { ruleId: "extra", impact: "minor", selector: "p", html: "", message: "Extra" },
        ]),
      ],
    };
    const expected = runAudit(doc, options);
    advanceClock();
    const schedule = vi.fn(async () => {});
    vi.stubGlobal("scheduler", { yield: schedule });
    const results = await Promise.all(
      [1, 2].map((budgetMs) => runAuditAsync(doc, { ...options, budgetMs })),
    );
    expect(schedule.mock.calls.length).toBeGreaterThan(4);
    for (const result of results) {
      expect(result).toEqual({ ...expected, timestamp: expect.any(Number) });
      expect(result.violations[0].message).toMatch(/^Contrast /);
      expect(result.violations.at(-1)?.element).toBe(doc.querySelector("p"));
      expect(result.skippedRules).toEqual([{ ruleId: colorContrast.id, error: "skip" }]);
    }
  });

  it("rejects before starting and between slices with the caller's abort reason", async () => {
    const doc = makeDoc(caption.repeat(4));
    advanceClock();
    const controller = new AbortController();
    const schedule = vi.fn(async () => controller.abort(new Error("superseded")));
    vi.stubGlobal("scheduler", { yield: schedule });
    const run = vi.fn(() => []);
    const options = {
      disabledRules,
      additionalRules: [colorContrast, custom(run)],
      budgetMs: 1,
      signal: controller.signal,
    };
    for (let i = 0; i < 2; i++) {
      await expect(runAuditAsync(doc, options)).rejects.toThrow("superseded");
    }
    expect(schedule).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
  });

  it("does not publish an audit cancelled by the last rule", async () => {
    const controller = new AbortController();
    const cancel = custom(() => {
      controller.abort("stop");
      return [];
    });
    await expect(
      runAuditAsync(makeDoc(""), {
        disabledRules,
        additionalRules: [cancel],
        signal: controller.signal,
      }),
    ).rejects.toBe("stop");
  });

  it.each([true, false])(
    "yields to a task without scheduler when MessageChannel is available = %s",
    async (channel) => {
      vi.stubGlobal("scheduler", undefined);
      if (!channel) vi.stubGlobal("MessageChannel", undefined);
      advanceClock();
      const run = vi.fn(() => []);
      const result = runAuditAsync(makeDoc(""), {
        disabledRules,
        additionalRules: [custom(run), custom(run)],
        budgetMs: 1,
      });
      await Promise.resolve();
      expect(run).toHaveBeenCalledOnce();
      await result;
      expect(run).toHaveBeenCalledTimes(2);
    },
  );
});
