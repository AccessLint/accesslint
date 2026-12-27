import { describe, it, expect, vi } from "vitest";
import { setContent } from "../integration/vitest-browser-helpers";
import { createChunkedAudit } from "../rules";
import { createObserver } from "./index";

describe("an observation session", () => {
  it("reuses completed checks in a browser content script and serializes each change", async () => {
    setContent(
      '<main><h1>Reports</h1><button id="menu" aria-expanded="false">Share</button><div role="status"></div></main>',
    );
    const events: string[] = [];
    const observer = createObserver(document, {
      includeSnapshot: true,
      onReport(report) {
        events.push(JSON.stringify(report));
      },
    });
    const audit = async (id: string) => {
      const task = createChunkedAudit(document, { componentMode: true });
      while (task.processChunk(6)) await new Promise(requestAnimationFrame);
      return observer.record(id, {
        violations: task.getViolations(),
        skippedRules: task.getSkippedRules(),
      });
    };
    const initial = await audit("panel-open");
    expect(initial).toMatchObject({ source: "provided", baseline: true, ms: { scan: 0 } });
    const button = document.querySelector("button")!;
    button.focus();
    button.setAttribute("aria-expanded", "true");
    document.querySelector('[role="status"]')!.textContent = "Sharing enabled";
    button.insertAdjacentHTML("afterend", '<input id="recipient" value="do-not-serialize">');
    const current = await audit("show-recipients");
    expect(current).toMatchObject({
      comparedTo: "panel-open",
      focus: { selector: expect.stringMatching(/#menu$/) },
      open: ["Share"],
    });
    expect(current.audit.added).toContainEqual(
      expect.objectContaining({ rule: "labels-and-names/form-label" }),
    );
    expect(current.changes).toContainEqual(
      expect.objectContaining({ to: { message: "Sharing enabled" } }),
    );
    expect(events).toHaveLength(2);
    expect(events[1]).not.toContain("do-not-serialize");
    expect(JSON.parse(events[1]).snapshot.violations[0]).not.toHaveProperty("element");
    observer.close();
  });

  it("cancels an unfinished wait and rejects work after close", async () => {
    setContent("<button>Save</button>");
    const onReport = vi.fn();
    const observer = createObserver(document, { onReport });
    const pending = observer.observe(1);
    await expect(observer.observe(2)).rejects.toThrow(/previous observation/);
    observer.close();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(onReport).not.toHaveBeenCalled();
    expect(() => observer.preview()).toThrow(/closed/i);
    await expect(observer.observe(3)).rejects.toThrow(/closed/i);
  });

  it("keeps the last delivered baseline after a subscriber rejects a report", async () => {
    setContent('<button aria-expanded="false">Menu</button>');
    const observer = createObserver(document, {
      quietMs: 10,
      onReport: async ({ id }) => {
        if (id === 2) throw Error("Disconnected");
      },
    });
    await observer.observe(1);
    document.querySelector("button")!.setAttribute("aria-expanded", "true");
    await expect(observer.observe(2)).rejects.toThrow("Disconnected");
    expect(await observer.observe(3)).toMatchObject({
      comparedTo: 1,
      changes: [{ from: { expanded: "false" }, to: { expanded: "true" } }],
    });
    observer.close();
  });

  it("bounds the summary and keeps all the target evidence on request", async () => {
    setContent(
      "<main><h1>Alerts</h1>" +
        Array.from(
          { length: 8 },
          (_, i) => `<button id="b${i}" aria-pressed="false">Item ${i}</button>`,
        ).join("") +
        "</main>",
    );
    const observer = createObserver(document, { quietMs: 10, includeSnapshot: true });
    await observer.observe(1);
    for (const button of document.querySelectorAll("button")) {
      button.textContent = "";
      button.setAttribute("aria-pressed", "true");
    }
    const report = await observer.observe(2);
    if (!report.settled) throw Error("Expected settled report");
    const group = report.audit.added?.find(({ rule }) => rule === "labels-and-names/button-name");
    expect(group?.count).toBe(8);
    expect(group?.targets).toHaveLength(3);
    expect(report.changes).toHaveLength(6);
    expect(report.moreChanges).toBe(2);
    expect(Object.keys(report.snapshot!.states)).toHaveLength(8);
    expect(report.snapshot!.violations.filter((v) => v.ruleId === group?.rule)).toHaveLength(8);
    observer.close();
  });
});
