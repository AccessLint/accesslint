import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prepareSources } from "./diff-sources.js";
import { requireComplete } from "./audit.js";

let cwd: string;
let temporary: string;
const file = (name: string) => join(cwd, name);
const put = (name: string, text: string) => writeFileSync(file(name), text);
const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const page =
  '<html lang="en"><title>Demo</title><main id="ready"><h1>Demo</h1><img src="/item"></main></html>';
const preview = `
const fs = require("node:fs");
require("node:http").createServer((req, res) => {
  if (req.url === '/missing') res.statusCode = 404;
  res.setHeader('Content-Type', 'text/html');
  res.end(fs.readFileSync("index.html"));
}).listen(+process.env.PORT, process.env.HOST, () => console.error("READY", process.pid, process.cwd()));
`;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "accesslint-repo-"));
  temporary = mkdtempSync(join(tmpdir(), "accesslint-sources-"));
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.test");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", join(temporary, "hooks"));
  put("index.html", page);
  put("preview.cjs", preview);
  put(
    "accesslint.config.json",
    JSON.stringify({ targets: { demo: { url: "http://localhost:3000/", waitFor: "#ready" } } }),
  );
  put(".gitignore", ".env\n");
  git("add", ".");
  git("commit", "-qm", "base");
  put("index.html", "stash");
  git("stash", "push", "-qm", "unrelated");
});

afterEach(() => {
  rmSync(temporary, { recursive: true, force: true });
  rmSync(cwd, { recursive: true, force: true });
});

function original() {
  return {
    index: readFileSync(file(".git/index")),
    branch: git("symbolic-ref", "HEAD"),
    head: git("rev-parse", "HEAD"),
    stash: git("rev-parse", "refs/stash"),
    files: git("--no-optional-locks", "status", "--porcelain"),
    page: readFileSync(file("index.html"), "utf8"),
  };
}

function edit() {
  put("index.html", "staged");
  git("add", "index.html");
  put("index.html", page.replace('<img src="/item">', '<button id="pay"></button>'));
  put("new file", "untracked");
  put(".env", "ignored");
}

describe("isolated builds", () => {
  it("rejects zero or incomplete rule coverage", () => {
    expect(() => requireComplete({ ruleCount: 0, skippedRules: [] })).toThrow(/Incomplete/);
    expect(() =>
      requireComplete({ ruleCount: 12, skippedRules: [{ ruleId: "image-alt", error: "timeout" }] }),
    ).toThrow(/image-alt/);
  });
  it.each([true, false])(
    "leaves the checkout, index and existing stash unchanged (dirty %s)",
    (dirty) => {
      if (dirty) edit();
      const before = original();
      const builds = prepareSources(cwd, "main", temporary);
      expect(builds.baseline.revision).toBe(before.head);
      expect(readFileSync(join(builds.baseline.cwd, "index.html"), "utf8")).toBe(page);
      expect(readFileSync(join(builds.current.cwd, "index.html"), "utf8")).toBe(before.page);
      expect(existsSync(join(builds.current.cwd, "new file"))).toBe(dirty);
      expect(existsSync(join(builds.current.cwd, ".env"))).toBe(false);
      writeFileSync(join(builds.current.cwd, "index.html"), "build output");
      expect(original()).toEqual(before);
    },
  );
  it("compares current files against the requested commit", () => {
    git("switch", "-qc", "feature");
    put("index.html", "new revision");
    git("commit", "-qam", "feature");
    const before = original();
    const builds = prepareSources(cwd, "main", temporary);
    expect(builds.baseline.revision).toBe(git("rev-parse", "main"));
    expect(builds.current.revision).toBe(before.head);
    expect(original()).toEqual(before);
  });
  it("declines unsupported source links", () => {
    symlinkSync(file("index.html"), file("link"));
    expect(() => prepareSources(cwd, "HEAD", temporary)).toThrow(/symlink/);
  });
});

describe.runIf(process.env.ACCESSLINT_TEST_CHROME === "1")("built diff CLI", () => {
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const start = (url: string, selector?: string, ...extra: string[]) => {
    const wait = selector ? ["--wait-for", selector] : [];
    const child = spawn(
      process.execPath,
      [cli, "diff", url, "--serve", "node preview.cjs", ...wait, "--format", "json", ...extra],
      { cwd },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (data) => (stdout += data));
    child.stderr.on("data", (data) => (stderr += data));
    return { child, stderr: () => stderr, stdout: () => stdout, exit: once(child, "close") };
  };

  it("records fresh previews and reports new and fixed violations without touching dirty files", async () => {
    edit();
    const before = original();
    const run = start("http://localhost:3000/cart?q=1#section", "#ready");
    expect((await run.exit)[0], run.stderr()).toBe(1);
    const report = JSON.parse(run.stdout());
    expect(report.current.url).toMatch(/\/cart\?q=1#section$/);
    expect(report.baseline.url).not.toBe(report.current.url);
    expect(report.violations.some((v: { selector: string }) => v.selector.includes("pay"))).toBe(
      true,
    );
    expect(report.fixed.length).toBeGreaterThan(0);
    expect(original()).toEqual(before);
  }, 30000);

  it("compares identical builds at one configured address with separate profiles and ports", async () => {
    const before = original();
    const run = start("demo");
    expect((await run.exit)[0], run.stderr()).toBe(0);
    const report = JSON.parse(run.stdout());
    expect(report.baseline.url).not.toBe(report.current.url);
    expect(report.violations).toEqual([]);
    expect(report.fixed).toEqual([]);
    expect(report.preExisting).toBeGreaterThan(0);
    expect(original()).toEqual(before);
  }, 30000);

  it("does not treat an error document as a completed preview", async () => {
    const run = start("http://localhost/missing", "#ready");
    expect((await run.exit)[0], run.stderr()).toBe(2);
    expect(run.stderr()).toContain("HTTP 404");
    expect(run.stdout()).toBe("");
  }, 20000);

  it("declines to compare a state missing on the current build", async () => {
    put("index.html", page.replace("ready", "pending"));
    const run = start("demo", undefined, "--wait-timeout", "1000");
    expect((await run.exit)[0], run.stderr()).toBe(2);
    expect(run.stderr()).toMatch(/current .+Timed out .+#ready/);
    expect(run.stdout()).toBe("");
  }, 20000);

  it("tears down its preview and copies on interruption", async () => {
    const before = original();
    const run = start("http://localhost/", "#never");
    await vi.waitFor(() => expect(run.stderr()).toContain("READY"), { timeout: 10000 });
    const [, pid, directory] = /READY (\d+) (.+)/.exec(run.stderr())!;
    run.child.kill("SIGINT");
    expect((await run.exit)[0], run.stderr()).toBe(2);
    expect(() => process.kill(Number(pid), 0)).toThrow();
    expect(existsSync(directory)).toBe(false);
    expect(original()).toEqual(before);
  }, 30000);
});
