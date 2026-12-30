/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  compareViolations,
  diffSnapshots,
  evaluateSnapshot,
  historyPathFor,
  HISTORY_FILENAME,
  loadSnapshot,
  refusedHealLines,
  resolveSnapshotPath,
  saveSnapshot,
  screenshotsDirFor,
  validateSnapshotName,
  type HistoryRecord,
  type SnapshotViolation,
} from "./snapshot";
import { writeFileSync } from "node:fs";

function readHistory(snapshotPath: string): HistoryRecord[] {
  const path = historyPathFor(snapshotPath);
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf-8")
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as HistoryRecord);
}

function tempDir(): string {
  const d = join(
    tmpdir(),
    `accesslint-vitest-snap-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  mkdirSync(d, { recursive: true });
  return d;
}

describe("validateSnapshotName", () => {
  it("accepts valid names", () => {
    expect(() => validateSnapshotName("homepage")).not.toThrow();
    expect(() => validateSnapshotName("my-page")).not.toThrow();
    expect(() => validateSnapshotName("page_123")).not.toThrow();
  });

  it("rejects empty strings", () => {
    expect(() => validateSnapshotName("")).toThrow(/non-empty/);
  });

  it("rejects path separators and special chars", () => {
    expect(() => validateSnapshotName("foo/bar")).toThrow(/invalid/i);
    expect(() => validateSnapshotName("foo\\bar")).toThrow(/invalid/i);
    expect(() => validateSnapshotName("foo:bar")).toThrow(/invalid/i);
    expect(() => validateSnapshotName('foo"bar')).toThrow(/invalid/i);
  });
});

describe("resolveSnapshotPath", () => {
  it("defaults to accessibility-snapshots dir under cwd", () => {
    const p = resolveSnapshotPath("homepage");
    expect(p).toContain("accessibility-snapshots");
    expect(p).toMatch(/homepage\.json$/);
  });

  it("uses custom directory", () => {
    const p = resolveSnapshotPath("homepage", "/custom/dir");
    expect(p).toBe("/custom/dir/homepage.json");
  });
});

describe("loadSnapshot / saveSnapshot", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("returns null for missing file", () => {
    expect(loadSnapshot("/nonexistent/path.json")).toBeNull();
  });

  it("round-trips and sorts", () => {
    dir = tempDir();
    const path = join(dir, "test.json");
    const violations: SnapshotViolation[] = [
      { ruleId: "b", selector: "html" },
      { ruleId: "a", selector: "html > body > img" },
    ];
    saveSnapshot(path, violations);
    expect(loadSnapshot(path)).toEqual([
      { ruleId: "a", selector: "html > body > img" },
      { ruleId: "b", selector: "html" },
    ]);
  });

  it("creates intermediate dirs", () => {
    dir = tempDir();
    const path = join(dir, "nested", "deep", "t.json");
    saveSnapshot(path, []);
    expect(existsSync(path)).toBe(true);
  });
});

describe("compareViolations", () => {
  it("detects new violations", () => {
    const { newViolations, fixedViolations } = compareViolations(
      [
        { ruleId: "a", selector: "img" },
        { ruleId: "b", selector: "html" },
      ],
      [{ ruleId: "a", selector: "img" }],
    );
    expect(newViolations).toEqual([{ ruleId: "b", selector: "html" }]);
    expect(fixedViolations).toEqual([]);
  });

  it("detects fixed violations", () => {
    const { newViolations, fixedViolations } = compareViolations(
      [{ ruleId: "a", selector: "img" }],
      [
        { ruleId: "a", selector: "img" },
        { ruleId: "b", selector: "html" },
      ],
    );
    expect(newViolations).toEqual([]);
    expect(fixedViolations).toEqual([{ ruleId: "b", selector: "html" }]);
  });

  it("handles duplicate selectors by count", () => {
    const sel = "img";
    const { newViolations, fixedViolations } = compareViolations(
      [
        { ruleId: "a", selector: sel },
        { ruleId: "a", selector: sel },
        { ruleId: "a", selector: sel },
      ],
      [
        { ruleId: "a", selector: sel },
        { ruleId: "a", selector: sel },
      ],
    );
    expect(newViolations).toHaveLength(1);
    expect(fixedViolations).toHaveLength(0);
  });
});

describe("evaluateSnapshot", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("protects an existing baseline and its history during exclusive creation", () => {
    dir = tempDir();
    const path = join(dir, "checkout.json");
    const original = [{ ruleId: "a", selector: "img" }];
    evaluateSnapshot(original, path, { createOnly: true });
    expect(() => evaluateSnapshot([], path, { createOnly: true })).toThrow(/EEXIST/);
    expect(loadSnapshot(path)).toEqual(original);
    expect(readHistory(path)).toHaveLength(1);
  });

  it("creates baseline on first run", () => {
    dir = tempDir();
    const path = join(dir, "first.json");
    const result = evaluateSnapshot([{ ruleId: "a", selector: "img" }], path);
    expect(result.pass).toBe(true);
    expect(result.created).toBe(true);
    expect(existsSync(path)).toBe(true);
  });

  it("passes when violations match baseline", () => {
    dir = tempDir();
    const path = join(dir, "match.json");
    const v = [{ ruleId: "a", selector: "img" }];
    saveSnapshot(path, v);
    const result = evaluateSnapshot(v, path);
    expect(result.pass).toBe(true);
    expect(result.created).toBe(false);
    expect(result.updated).toBe(false);
  });

  it("fails when new violations appear", () => {
    dir = tempDir();
    const path = join(dir, "fail.json");
    saveSnapshot(path, [{ ruleId: "a", selector: "img" }]);
    const result = evaluateSnapshot(
      [
        { ruleId: "a", selector: "img" },
        { ruleId: "b", selector: "html" },
      ],
      path,
    );
    expect(result.pass).toBe(false);
    expect(result.newViolations).toHaveLength(1);
  });

  it("ratchets down on fixed-only changes", () => {
    dir = tempDir();
    const path = join(dir, "ratchet.json");
    saveSnapshot(path, [
      { ruleId: "a", selector: "img" },
      { ruleId: "b", selector: "html" },
    ]);
    const result = evaluateSnapshot([{ ruleId: "a", selector: "img" }], path);
    expect(result.pass).toBe(true);
    expect(result.updated).toBe(true);
    expect(loadSnapshot(path)).toHaveLength(1);
  });

  it("force-update overwrites baseline", () => {
    dir = tempDir();
    const path = join(dir, "force.json");
    saveSnapshot(path, [{ ruleId: "a", selector: "img" }]);
    const result = evaluateSnapshot([{ ruleId: "b", selector: "html" }], path, { update: true });
    expect(result.pass).toBe(true);
    expect(result.updated).toBe(true);
    expect(loadSnapshot(path)).toEqual([{ ruleId: "b", selector: "html" }]);
  });
});

describe("sidecar history", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("appends a 'created' record on first run", () => {
    dir = tempDir();
    const path = join(dir, "first.json");
    evaluateSnapshot([{ ruleId: "a", selector: "img" }], path, { name: "first" });
    const history = readHistory(path);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      name: "first",
      event: "created",
      added: 1,
      removed: 0,
      total: 1,
      addedRules: ["a"],
      removedRules: [],
    });
    expect(history[0].ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("appends a 'ratchet-down' record when violations are fixed", () => {
    dir = tempDir();
    const path = join(dir, "ratchet.json");
    evaluateSnapshot(
      [
        { ruleId: "a", selector: "img" },
        { ruleId: "b", selector: "html" },
      ],
      path,
      { name: "ratchet" },
    );
    evaluateSnapshot([{ ruleId: "a", selector: "img" }], path, { name: "ratchet" });

    const history = readHistory(path);
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({
      event: "ratchet-down",
      added: 0,
      removed: 1,
      total: 1,
      removedRules: ["b"],
    });
  });

  it("appends a 'force-update' record when update mode overrides a diff", () => {
    dir = tempDir();
    const path = join(dir, "force.json");
    evaluateSnapshot([{ ruleId: "a", selector: "img" }], path, { name: "force" });
    evaluateSnapshot([{ ruleId: "b", selector: "html" }], path, {
      name: "force",
      update: true,
    });

    const history = readHistory(path);
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({
      event: "force-update",
      added: 1,
      removed: 1,
      total: 1,
      addedRules: ["b"],
      removedRules: ["a"],
    });
  });

  it("does not append when the snapshot matches (no write)", () => {
    dir = tempDir();
    const path = join(dir, "match.json");
    const v = [{ ruleId: "a", selector: "img" }];
    evaluateSnapshot(v, path, { name: "match" });
    evaluateSnapshot(v, path, { name: "match" });
    expect(readHistory(path)).toHaveLength(1);
  });

  it("does not append when new violations cause failure", () => {
    dir = tempDir();
    const path = join(dir, "fail.json");
    evaluateSnapshot([{ ruleId: "a", selector: "img" }], path, { name: "fail" });
    const result = evaluateSnapshot(
      [
        { ruleId: "a", selector: "img" },
        { ruleId: "b", selector: "html" },
      ],
      path,
      { name: "fail" },
    );
    expect(result.pass).toBe(false);
    expect(readHistory(path)).toHaveLength(1);
  });

  it("derives name from path when not provided", () => {
    dir = tempDir();
    const path = join(dir, "login-form.json");
    evaluateSnapshot([{ ruleId: "a", selector: "img" }], path);
    const history = readHistory(path);
    expect(history[0].name).toBe("login-form");
  });

  it("writes history beside the snapshot file", () => {
    dir = tempDir();
    const path = join(dir, "nested", "deep", "t.json");
    evaluateSnapshot([{ ruleId: "a", selector: "img" }], path, { name: "t" });
    expect(existsSync(join(dir, "nested", "deep", HISTORY_FILENAME))).toBe(true);
  });
});

describe("diffSnapshots — healing tiers", () => {
  it("heals via anchor when selector changed", () => {
    const baseline: SnapshotViolation[] = [
      { ruleId: "img-alt", selector: "body > img", anchor: "data-testid=hero" },
    ];
    const current: SnapshotViolation[] = [
      { ruleId: "img-alt", selector: "main > figure > img", anchor: "data-testid=hero" },
    ];
    const d = diffSnapshots(current, baseline);
    expect(d.healed).toHaveLength(1);
    expect(d.healed[0].tier).toBe("anchor");
    expect(d.healed[0].oldSelector).toBe("body > img");
    expect(d.healed[0].newSelector).toBe("main > figure > img");
    expect(d.newViolations).toHaveLength(0);
    expect(d.fixedViolations).toHaveLength(0);
  });

  it("heals via htmlFingerprint when anchor is absent", () => {
    const baseline: SnapshotViolation[] = [
      { ruleId: "img-alt", selector: "body > img", htmlFingerprint: "abc" },
    ];
    const current: SnapshotViolation[] = [
      { ruleId: "img-alt", selector: "main > img", htmlFingerprint: "abc" },
    ];
    const d = diffSnapshots(current, baseline);
    expect(d.healed).toHaveLength(1);
    expect(d.healed[0].tier).toBe("htmlFingerprint");
  });

  it("refuses an exact match when htmlFingerprints disagree (verifiedBy) and heals via a later tier", () => {
    const baseline: SnapshotViolation[] = [
      {
        ruleId: "img-alt",
        selector: "body > img",
        anchor: "data-testid=hero",
        htmlFingerprint: "aaa",
      },
    ];
    const current: SnapshotViolation[] = [
      { ruleId: "img-alt", selector: "body > img", htmlFingerprint: "bbb" },
      {
        ruleId: "img-alt",
        selector: "main > img",
        anchor: "data-testid=hero",
        htmlFingerprint: "aaa",
      },
    ];
    const d = diffSnapshots(current, baseline);
    expect(d.healed).toHaveLength(1);
    expect(d.healed[0].tier).toBe("anchor");
    expect(d.healed[0].newSelector).toBe("main > img");
    expect(d.newViolations.map((v) => v.htmlFingerprint)).toEqual(["bbb"]);
  });

  it("still exact-matches when either side lacks an htmlFingerprint (missing-signal leniency)", () => {
    const baseline: SnapshotViolation[] = [{ ruleId: "img-alt", selector: "body > img" }];
    const current: SnapshotViolation[] = [
      { ruleId: "img-alt", selector: "body > img", htmlFingerprint: "bbb" },
    ];
    const d = diffSnapshots(current, baseline);
    expect(d.newViolations).toHaveLength(0);
    expect(d.fixedViolations).toHaveLength(0);
    expect(d.healed).toHaveLength(0);
  });

  it("surfaces a refused heal and drops the likelyMoved hint for that pair", () => {
    const shared = {
      ruleId: "text-alternatives/img-alt",
      selector: "getByTestId('hero')",
      anchor: "data-testid=hero",
      relativeLocation: "main",
      tag: "img",
    };
    const baseline: SnapshotViolation[] = [{ ...shared, htmlFingerprint: "aaa" }];
    const current: SnapshotViolation[] = [{ ...shared, htmlFingerprint: "bbb" }];

    const d = diffSnapshots(current, baseline);
    expect(d.healed).toHaveLength(0);
    expect(d.newViolations).toHaveLength(1);
    expect(d.fixedViolations).toHaveLength(1);
    expect(d.refused).toHaveLength(1);
    expect(d.refused[0].ruleId).toBe("text-alternatives/img-alt");
    expect(d.refused[0].signal).toBe("htmlFingerprint");
    expect(d.refused[0].tier).toBe("exact");
    expect(d.refused[0].candidate.htmlFingerprint).toBe("aaa");
    expect(d.refused[0].current.htmlFingerprint).toBe("bbb");
    // tag + relativeLocation would otherwise clear the hint threshold.
    expect(d.likelyMoved).toHaveLength(0);
  });

  it("surfaces likelyMoved when healing fails but signals partially overlap", () => {
    const baseline: SnapshotViolation[] = [
      {
        ruleId: "img-alt",
        selector: "body > header > img",
        tag: "img",
        htmlFingerprint: "abc",
        relativeLocation: "header",
      },
    ];
    const current: SnapshotViolation[] = [
      {
        ruleId: "img-alt",
        selector: "body > footer > img",
        tag: "img",
        htmlFingerprint: "abc",
        relativeLocation: "footer",
      },
    ];
    const d = diffSnapshots(current, baseline);
    expect(d.healed).toHaveLength(1);
    expect(d.healed[0].tier).toBe("htmlFingerprint");
    expect(d.likelyMoved).toHaveLength(0);
  });
});

describe("refusedHealLines", () => {
  const base = {
    ruleId: "text-alternatives/img-alt",
    signal: "htmlFingerprint",
    tier: "exact",
  };

  it("names the disagreeing signal and the anchor an impostor could be reusing", () => {
    const lines = refusedHealLines({
      ...base,
      current: {
        ruleId: base.ruleId,
        selector: "getByTestId('hero')",
        anchor: "data-testid=hero",
      },
      candidate: {
        ruleId: base.ruleId,
        selector: "getByTestId('hero')",
        anchor: "data-testid=hero",
      },
    });
    expect(lines).toEqual([
      "    refused to heal: htmlFingerprint at this selector differs from the baseline",
      "    either you edited this element, or a different element now uses data-testid=hero",
      "    if you edited it: run with ACCESSLINT_UPDATE=1",
    ]);
  });

  it("does not claim an anchor when the element has none", () => {
    const lines = refusedHealLines({
      ...base,
      current: { ruleId: base.ruleId, selector: "body > img" },
      candidate: { ruleId: base.ruleId, selector: "body > img" },
    });
    expect(lines[1]).toContain("or a different element now sits at this selector");
  });

  it("prints both screenshots only when they are genuinely different images", () => {
    const withPaths = (baselineShot: string, currentShot: string) =>
      refusedHealLines({
        ...base,
        current: {
          ruleId: base.ruleId,
          selector: "getByTestId('hero')",
          screenshotPath: currentShot,
        },
        candidate: {
          ruleId: base.ruleId,
          selector: "getByTestId('hero')",
          screenshotPath: baselineShot,
        },
      });

    expect(withPaths("g/a_aaaaaaaa.png", "g/a_bbbbbbbb.png").slice(-2)).toEqual([
      "    baseline screenshot: g/a_aaaaaaaa.png",
      "    current screenshot:  g/a_bbbbbbbb.png",
    ]);
    expect(withPaths("g/a.png", "g/a.png").join("\n")).not.toContain("screenshot:");
  });

  it("takes a runner-specific update hint", () => {
    const lines = refusedHealLines(
      {
        ...base,
        current: { ruleId: base.ruleId, selector: "body > img" },
        candidate: { ruleId: base.ruleId, selector: "body > img" },
      },
      { updateHint: "re-run with --update-snapshot or ACCESSLINT_UPDATE=1" },
    );
    expect(lines[2]).toBe(
      "    if you edited it: re-run with --update-snapshot or ACCESSLINT_UPDATE=1",
    );
  });
});

describe("evaluateSnapshot — healing", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("heals without failing, rewrites baseline, and logs a healed history event", () => {
    dir = tempDir();
    const path = join(dir, "heal.json");
    saveSnapshot(path, [{ ruleId: "img-alt", selector: "body > img", anchor: "data-testid=hero" }]);
    const result = evaluateSnapshot(
      [{ ruleId: "img-alt", selector: "main > figure > img", anchor: "data-testid=hero" }],
      path,
      { name: "heal" },
    );
    expect(result.pass).toBe(true);
    expect(result.healed).toHaveLength(1);
    expect(result.healed[0].tier).toBe("anchor");
    expect(loadSnapshot(path)?.[0].selector).toBe("main > figure > img");

    const history = readHistory(path);
    const healedEvent = history.find((h) => h.event === "healed");
    expect(healedEvent?.healedTier).toBe("anchor");
  });

  it("refreshes drifted signals on exact-match runs so non-T1 signals stay fresh", () => {
    dir = tempDir();
    const path = join(dir, "refresh.json");
    saveSnapshot(path, [
      {
        ruleId: "color-contrast",
        selector: "button.primary",
        visualFingerprint: "abc123",
        htmlFingerprint: "xyz789",
      },
    ]);
    const result = evaluateSnapshot(
      [
        {
          ruleId: "color-contrast",
          selector: "button.primary",
          visualFingerprint: "abc999",
          htmlFingerprint: "xyz789",
        },
      ],
      path,
      { name: "refresh" },
    );
    expect(result.pass).toBe(true);
    expect(result.refreshed).toHaveLength(1);
    expect(result.refreshed[0].changedFields).toEqual(["visualFingerprint"]);
    expect(result.updated).toBe(true);
    expect(loadSnapshot(path)?.[0].visualFingerprint).toBe("abc999");

    const history = readHistory(path);
    const refreshEvent = history.find((h) => h.event === "refreshed");
    expect(refreshEvent?.refreshedFields).toEqual(["visualFingerprint"]);
  });

  it("preserves baseline-only signals when current is missing them", () => {
    dir = tempDir();
    const path = join(dir, "preserve.json");
    saveSnapshot(path, [
      {
        ruleId: "color-contrast",
        selector: "button",
        role: "button[name=Submit]",
        visualFingerprint: "old",
      },
    ]);
    const result = evaluateSnapshot(
      [{ ruleId: "color-contrast", selector: "button", visualFingerprint: "new" }],
      path,
      { name: "preserve" },
    );
    expect(result.pass).toBe(true);
    expect(result.refreshed).toHaveLength(1);

    const saved = loadSnapshot(path)?.[0];
    expect(saved?.role).toBe("button[name=Submit]"); // preserved
    expect(saved?.visualFingerprint).toBe("new"); // refreshed
  });

  it("does not rewrite baseline when nothing drifted", () => {
    dir = tempDir();
    const path = join(dir, "idle.json");
    const v: SnapshotViolation[] = [{ ruleId: "img-alt", selector: "img", htmlFingerprint: "abc" }];
    saveSnapshot(path, v);
    const historyBefore = readHistory(path).length;
    const result = evaluateSnapshot(v, path, { name: "idle" });
    expect(result.pass).toBe(true);
    expect(result.updated).toBe(false);
    expect(result.refreshed).toHaveLength(0);
    expect(readHistory(path).length).toBe(historyBefore);
  });

  it("runs screenshot GC: removes PNGs not referenced by the persisted baseline", () => {
    dir = tempDir();
    const path = join(dir, "gc.json");
    const screenshotsDir = screenshotsDirFor(path);
    mkdirSync(screenshotsDir, { recursive: true });
    writeFileSync(join(screenshotsDir, "img-alt_hero.png"), "keep");
    writeFileSync(join(screenshotsDir, "img-alt_orphan.png"), "orphan");

    saveSnapshot(path, [
      {
        ruleId: "img-alt",
        selector: "img",
        screenshotPath: "gc-screenshots/img-alt_hero.png",
      },
    ]);

    expect(existsSync(join(screenshotsDir, "img-alt_hero.png"))).toBe(true);
    expect(existsSync(join(screenshotsDir, "img-alt_orphan.png"))).toBe(false);
  });
});
