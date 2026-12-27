import { afterEach, describe, expect, it, vi } from "vitest";
import { createChunkedAudit, rules } from "../rules";
import { imgAlt } from "../rules/text-alternatives/img-alt";
import { completeChunkedAudit, makeDoc } from "../test-helpers";
import { createObserver } from "./index";

function scan(doc: Document) {
  const disabledRules = rules.filter((rule) => rule !== imgAlt).map((rule) => rule.id);
  return completeChunkedAudit(createChunkedAudit(doc, { disabledRules }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("recording extension audits", () => {
  it("publishes a completed chunked audit without rerunning rules or exposing DOM data", async () => {
    const doc = makeDoc('<img id="logo" data-testid="brand"><button></button>');
    const run = vi.spyOn(imgAlt, "run");
    const observer = createObserver(doc, { includeSnapshot: true, preferTestIds: true });
    const audit = scan(doc);
    const report = await observer.record(0, audit);

    expect(run).toHaveBeenCalledOnce();
    expect(report).toMatchObject({
      id: 0,
      settled: true,
      source: "provided",
      baseline: true,
      comparedTo: null,
      ms: { scan: 0 },
      audit: {
        total: 1,
        existing: [{ rule: imgAlt.id, count: 1, targets: ['[data-testid="brand"]'] }],
      },
    });
    const { ruleId, impact, message } = audit.violations[0];
    expect(report.snapshot?.violations).toEqual([
      { ruleId, impact, message, selector: '[data-testid="brand"]' },
    ]);
    expect(audit.violations[0].element).toBe(doc.querySelector("img"));
  });

  it("does not count skipped checks as fixes or their return as new findings", async () => {
    const doc = makeDoc('<img id="logo">');
    const observer = createObserver(doc, { includeSnapshot: true });
    await observer.record(0, scan(doc));
    vi.spyOn(imgAlt, "run").mockImplementationOnce(() => {
      throw new Error("interrupted");
    });

    const skipped = await observer.record(1, scan(doc));
    expect(skipped.comparedTo).toBe(0);
    expect(skipped.audit).toMatchObject({ total: 0, cleared: [], skipped: [imgAlt.id] });
    expect(skipped.snapshot?.skippedRules).toEqual([{ ruleId: imgAlt.id, error: "interrupted" }]);

    const resumed = await observer.record(2, scan(doc));
    expect(resumed.comparedTo).toBe(1);
    expect(resumed.audit).toMatchObject({
      total: 1,
      added: [],
      unknown: [{ rule: imgAlt.id, targets: ["#logo"] }],
    });
  });

  it("keeps a private comparison state when a subscriber edits its snapshot", async () => {
    const doc = makeDoc('<img id="logo"><button id="menu" aria-expanded="false">Menu</button>');
    const button = doc.querySelector("button")!;
    const published: string[] = [];
    const observer = createObserver(doc, {
      includeSnapshot: true,
      onReport(report) {
        if (!report.settled || report.id !== "start") return;
        published.push(report.snapshot!.violations[0].selector);
        report.snapshot!.violations[0].selector = "#edited";
        report.snapshot!.states["#menu"].expanded = "true";
      },
    });
    await observer.record("start", scan(doc));
    expect(published).toEqual(["#logo"]);
    doc.querySelector("img")!.alt = "Brand";
    button.setAttribute("aria-expanded", "true");

    const next = await observer.record("open", scan(doc));
    expect(next.comparedTo).toBe("start");
    expect(next.audit.cleared).toMatchObject([{ rule: imgAlt.id, targets: ["#logo"] }]);
    expect(next.changes).toEqual([
      { target: "#menu", from: { expanded: "false" }, to: { expanded: "true" } },
    ]);
  });

  it("stops publishing after close and starts a fresh baseline on resume", async () => {
    const doc = makeDoc('<img id="logo">');
    const onReport = vi.fn();
    const observer = createObserver(doc, { onReport });
    await observer.record("start", scan(doc));
    observer.close();
    doc.querySelector("img")!.alt = "Brand";
    const audit = scan(doc);
    await expect(observer.record("paused", audit)).rejects.toThrow(/closed/i);
    expect(onReport).toHaveBeenCalledOnce();

    const resumed = createObserver(doc, { onReport });
    const report = await resumed.record("resume", audit);
    expect(report).toMatchObject({ baseline: true, comparedTo: null, audit: { existing: [] } });
    expect(onReport).toHaveBeenLastCalledWith(report);
  });
});
