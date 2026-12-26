import { describe, it, expect } from "vitest";
import { completeChunkedAudit, expectViolationResults, makeDoc } from "../test-helpers";
import { runAudit, diffAudit, getActiveRules, createChunkedAudit } from "./index";
import { generateDoc, SMALL_SIZE } from "../bench/fixtures";
import packageJson from "../../package.json";

describe("runAudit integration", () => {
  it("returns violations on a realistic document", () => {
    const doc = generateDoc(SMALL_SIZE);
    const result = runAudit(doc);

    expect(result.violations.length).toBeGreaterThan(0);
    expect(result.ruleCount).toBeGreaterThan(20);
    expect(result.timestamp).toBeGreaterThan(0);

    // Every violation should have required fields
    for (const v of result.violations) {
      expect(v.ruleId).toBeTruthy();
      expect(v.selector).toBeTruthy();
      expect(v.message).toBeTruthy();
      expect(["critical", "serious", "moderate", "minor"]).toContain(v.impact);
    }

    // Should find violations from multiple rule categories
    const ruleIds = new Set(result.violations.map((v) => v.ruleId));
    expect(ruleIds.has("text-alternatives/img-alt")).toBe(true);
    expect(ruleIds.has("navigable/link-name")).toBe(true);
    expect(ruleIds.has("navigable/empty-heading")).toBe(true);
  }, 30_000);

  it("returns no violations on a clean document", () => {
    const doc = makeDoc(
      '<html lang="en"><head><title>Clean</title></head><body><main><h1>Hello</h1><p>World</p></main></body></html>',
    );
    const result = runAudit(doc);
    expect(result.violations).toHaveLength(0);
  });

  it("reports the test engine and audited document environment", () => {
    const doc = makeDoc(
      '<html lang="en"><head><title>Metadata</title></head><body><main><h1>Hello</h1></main></body></html>',
    );

    const result = runAudit(doc);
    const view = doc.defaultView!;

    expect(result.testEngine).toEqual({ name: "accesslint", version: packageJson.version });
    expect(result.testEnvironment).toEqual({
      userAgent: view.navigator.userAgent,
      windowWidth: view.innerWidth,
      windowHeight: view.innerHeight,
      orientationAngle: view.screen.orientation?.angle ?? 0,
      orientationType: view.screen.orientation?.type ?? "portrait-primary",
    });
  });

  it("is deterministic across runs", () => {
    const doc = generateDoc(SMALL_SIZE);
    const a = runAudit(doc);
    const b = runAudit(doc);

    expect(a.violations.length).toBe(b.violations.length);
    expect(a.violations.map((v) => v.ruleId)).toEqual(b.violations.map((v) => v.ruleId));
  }, 30_000);

  it("refreshes a button's name across audits when a label is added and removed", () => {
    const doc = makeDoc("<button></button><button>Cancel</button>");
    const button = doc.querySelector("button")!;
    const before = runAudit(doc, { componentMode: true });
    expect(before.skippedRules).toEqual([]);
    expectViolationResults(doc, before.violations, {
      ruleId: "labels-and-names/button-name",
      targets: ["button:first-child"],
    });
    expect(before.violations[0].element).toBe(button);
    expect(before.violations[0].fix).toEqual({ type: "add-text-content" });

    button.setAttribute("aria-label", "Save");
    const named = completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }));
    expect(named).toEqual({ violations: [], skippedRules: [] });

    button.removeAttribute("aria-label");
    const restored = runAudit(doc, { componentMode: true });
    expect(restored.skippedRules).toEqual([]);
    expectViolationResults(doc, restored.violations, {
      ruleId: "labels-and-names/button-name",
      targets: ["button:first-child"],
    });
    expect(restored.violations[0].element).toBe(button);
    expect(restored.violations[0].fix).toEqual({ type: "add-text-content" });
  });

  it("recomputes contrast after editing the same paragraph between completed audits", () => {
    const doc = makeDoc('<p style="color:#ccc; background-color:white">Payment is due today.</p>');
    const paragraph = doc.querySelector("p")!;
    const before = completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }));
    expect(before.skippedRules).toEqual([]);
    expectViolationResults(doc, before.violations, {
      ruleId: "distinguishable/color-contrast",
      targets: ["p"],
    });
    expect(before.violations[0].element).toBe(paragraph);

    paragraph.style.color = "black";
    const repaired = runAudit(doc, { componentMode: true });
    expect(repaired.violations).toEqual([]);
    expect(repaired.skippedRules).toEqual([]);

    paragraph.style.color = "#ccc";
    const restored = completeChunkedAudit(createChunkedAudit(doc, { componentMode: true }));
    expect(restored.skippedRules).toEqual([]);
    expectViolationResults(doc, restored.violations, {
      ruleId: "distinguishable/color-contrast",
      targets: ["p"],
    });
    expect(restored.violations[0].element).toBe(paragraph);
  });

  it("backfills element from selector when an imperative rule omits it", () => {
    // color-contrast is one of many imperative rules that build violation
    // objects without `element: el`. After runAudit the element should be
    // resolved from the selector so post-processors (e.g.
    // attachReactFiberSource) can read fiber data off it.
    const doc = makeDoc(
      '<html lang="en"><head><title>T</title></head><body><main>' +
        '<p style="color:#ccc;background:#fff">Low contrast</p>' +
        "</main></body></html>",
    );
    const result = runAudit(doc);
    const violation = result.violations.find((v) => v.ruleId === "distinguishable/color-contrast");
    expect(violation).toBeDefined();
    expect(violation!.element).toBeDefined();
    expect(violation!.element!.tagName).toBe("P");
  });

  it("createChunkedAudit also backfills element on getViolations()", () => {
    const doc = makeDoc(
      '<html lang="en"><head><title>T</title></head><body><main>' +
        '<p style="color:#ccc;background:#fff">Low contrast</p>' +
        "</main></body></html>",
    );
    const chunked = createChunkedAudit(doc);
    while (chunked.processChunk(50)) {
      // drain
    }
    const violations = chunked.getViolations();
    const violation = violations.find((v) => v.ruleId === "distinguishable/color-contrast");
    expect(violation).toBeDefined();
    expect(violation!.element).toBeDefined();
    expect(violation!.element!.tagName).toBe("P");
  });
});

describe("componentMode", () => {
  const PAGE_LEVEL_RULES = [
    "navigable/document-title",
    "navigable/bypass",
    "navigable/page-has-heading-one",
    "navigable/skip-link",
    "readable/html-has-lang",
    "readable/html-lang-valid",
    "readable/html-xml-lang-mismatch",
    "landmarks/landmark-main",
    "landmarks/no-duplicate-banner",
    "landmarks/no-duplicate-contentinfo",
    "landmarks/no-duplicate-main",
    "landmarks/banner-is-top-level",
    "landmarks/contentinfo-is-top-level",
    "landmarks/main-is-top-level",
    "landmarks/complementary-is-top-level",
    "landmarks/landmark-unique",
    "landmarks/region",
    "distinguishable/meta-viewport",
    "enough-time/meta-refresh",
    "enough-time/meta-refresh-no-exception",
    "adaptable/orientation-lock",
    "aria/aria-hidden-body",
  ];

  it("excludes page-level rules when componentMode is true", () => {
    const active = getActiveRules({ componentMode: true });
    const activeIds = active.map((r) => r.id);

    for (const id of PAGE_LEVEL_RULES) {
      expect(activeIds).not.toContain(id);
    }
  });

  it("still includes component-level rules", () => {
    const active = getActiveRules({ componentMode: true });
    const activeIds = active.map((r) => r.id);

    expect(activeIds).toContain("text-alternatives/img-alt");
    expect(activeIds).toContain("navigable/link-name");
    expect(activeIds).toContain("labels-and-names/form-label");
    expect(activeIds).toContain("labels-and-names/button-name");
    expect(activeIds).toContain("aria/aria-roles");
    expect(activeIds).toContain("distinguishable/color-contrast");
  });

  it("suppresses page-level violations on component fragments", () => {
    const doc = makeDoc('<div><img src="photo.jpg"><a href="/"></a></div>');
    const result = runAudit(doc, { componentMode: true });

    // Should find component-level violations
    const ruleIds = result.violations.map((v) => v.ruleId);
    expect(ruleIds).toContain("text-alternatives/img-alt");
    expect(ruleIds).toContain("navigable/link-name");

    // Should NOT find page-level violations
    for (const id of PAGE_LEVEL_RULES) {
      expect(ruleIds).not.toContain(id);
    }
  });

  it("includes page-level rules when componentMode is false", () => {
    const active = getActiveRules({ componentMode: false });
    const activeIds = active.map((r) => r.id);

    for (const id of PAGE_LEVEL_RULES) {
      expect(activeIds).toContain(id);
    }
  });
});

describe("diffAudit", () => {
  it("detects added violations", () => {
    const before = runAudit(
      makeDoc(
        '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1></main></body></html>',
      ),
    );
    const after = runAudit(
      makeDoc(
        '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1><img src="x.jpg"></main></body></html>',
      ),
    );

    const diff = diffAudit(before, after);
    expect(diff.added.length).toBeGreaterThan(0);
    expect(diff.added.some((v) => v.ruleId === "text-alternatives/img-alt")).toBe(true);
    expect(diff.fixed).toHaveLength(0);
  });

  it("detects fixed violations", () => {
    const before = runAudit(
      makeDoc(
        '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1><img src="x.jpg"></main></body></html>',
      ),
    );
    const after = runAudit(
      makeDoc(
        '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1><img src="x.jpg" alt="A red barn"></main></body></html>',
      ),
    );

    const diff = diffAudit(before, after);
    expect(diff.fixed.some((v) => v.ruleId === "text-alternatives/img-alt")).toBe(true);
    expect(diff.added).toHaveLength(0);
  });

  it("matches the same rule and target across equivalent renders", () => {
    const first = makeDoc('<img src="lake.jpg">');
    const second = makeDoc('<img src="lake.jpg">');
    const before = runAudit(first, { componentMode: true });
    const after = runAudit(second, { componentMode: true });

    const diff = diffAudit(before, after);
    expect(before.skippedRules).toEqual([]);
    expect(after.skippedRules).toEqual([]);
    expect(diff.unchanged).toHaveLength(1);
    expect(diff.unchanged[0].ruleId).toBe("text-alternatives/img-alt");
    expect(diff.unchanged[0].element).toBe(second.querySelector("img"));
    expect(diff.added).toHaveLength(0);
    expect(diff.fixed).toHaveLength(0);
  });

  it("keeps a rule and selector unchanged when the suggested repair changes", () => {
    const first = makeDoc('<button aria-bad-one="x">Save</button>');
    const second = makeDoc('<button aria-bad-two="x">Save</button>');
    const before = runAudit(first, {
      componentMode: true,
      disabledRules: ["aria/aria-allowed-attr"],
    });
    const after = runAudit(second, {
      componentMode: true,
      disabledRules: ["aria/aria-allowed-attr"],
    });

    expect(before.skippedRules).toEqual([]);
    expect(after.skippedRules).toEqual([]);
    expect(before.violations).toHaveLength(1);
    expect(before.violations[0].ruleId).toBe("aria/aria-valid-attr");
    expect(before.violations[0].element).toBe(first.querySelector("button"));
    expect(before.violations[0].fix).toMatchObject({ attribute: "aria-bad-one" });
    const diff = diffAudit(before, after);
    expect(diff.unchanged).toHaveLength(1);
    expect(diff.unchanged[0].ruleId).toBe("aria/aria-valid-attr");
    expect(diff.unchanged[0].element).toBe(second.querySelector("button"));
    expect(diff.unchanged[0].fix).toMatchObject({ attribute: "aria-bad-two" });
    expect(diff.added).toHaveLength(0);
    expect(diff.fixed).toHaveLength(0);
  });

  it("handles empty results", () => {
    const empty = {
      url: "",
      timestamp: 0,
      testEngine: { name: "accesslint" as const, version: packageJson.version },
      testEnvironment: {
        userAgent: "",
        windowWidth: 0,
        windowHeight: 0,
        orientationAngle: 0,
        orientationType: "portrait-primary",
      },
      violations: [],
      ruleCount: 0,
      skippedRules: [],
    };
    const diff = diffAudit(empty, empty);
    expect(diff.added).toHaveLength(0);
    expect(diff.fixed).toHaveLength(0);
    expect(diff.unchanged).toHaveLength(0);
  });

  it("correctly classifies a mix of added, fixed, and unchanged", () => {
    const before = runAudit(makeDoc('<div><img src="a.jpg"><button>OK</button></div>'), {
      componentMode: true,
    });
    // Fix the img, break the button
    const after = runAudit(makeDoc('<div><img src="a.jpg" alt="photo"><button></button></div>'), {
      componentMode: true,
    });

    const diff = diffAudit(before, after);
    expect(diff.fixed.some((v) => v.ruleId === "text-alternatives/img-alt")).toBe(true);
    expect(diff.added.some((v) => v.ruleId === "labels-and-names/button-name")).toBe(true);
  });
});

describe("skippedRules", () => {
  it("collects rules that throw into skippedRules", () => {
    const throwingRule = {
      id: "test/throws",
      category: "test",
      wcag: [],
      level: "A" as const,
      description: "A rule that always throws",
      run() {
        throw new Error("boom");
      },
    };

    const doc = makeDoc(
      '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1></main></body></html>',
    );
    const result = runAudit(doc, { additionalRules: [throwingRule] });

    expect(result.skippedRules).toEqual([{ ruleId: "test/throws", error: "boom" }]);
  });

  it("returns empty skippedRules when no rules throw", () => {
    const doc = makeDoc(
      '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1></main></body></html>',
    );
    const result = runAudit(doc);

    expect(result.skippedRules).toEqual([]);
  });

  it("collects skipped rules in createChunkedAudit", () => {
    const throwingRule = {
      id: "test/chunked-throws",
      category: "test",
      wcag: [],
      level: "A" as const,
      description: "A rule that always throws",
      run() {
        throw new Error("chunked boom");
      },
    };

    const doc = makeDoc(
      '<html lang="en"><head><title>T</title></head><body><main><h1>Hi</h1></main></body></html>',
    );
    const audit = createChunkedAudit(doc, { additionalRules: [throwingRule] });

    // Process all rules in one chunk
    expect(audit.processChunk(Number.POSITIVE_INFINITY)).toBe(false);

    expect(audit.getSkippedRules()).toEqual([
      { ruleId: "test/chunked-throws", error: "chunked boom" },
    ]);
  });
});
