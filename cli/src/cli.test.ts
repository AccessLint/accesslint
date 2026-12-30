import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, it, expect } from "vitest";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const chrome = fileURLToPath(new URL("../../chrome/dist/cli.js", import.meta.url));
let cwd: string;
function invoke(...args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ACCESSLINT_UPDATE: "1" },
    timeout: 20000,
  });
}

describe.runIf(process.env.ACCESSLINT_TEST_CHROME === "1")("installed commands", () => {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "accesslint-cmd-"));
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  it("advertises canonical commands and sends alias warnings to stderr", () => {
    const help = invoke("--help").stdout;
    expect(help).toContain("init|doctor|scan|snapshot|diff|lab|browser");
    expect(help).not.toContain("tunnel");
    const options = ["--dry-run", "--workflow-sha", "a".repeat(40)];
    const canonical = invoke("lab", "init", ...options);
    expect(canonical.status, canonical.stderr).toBe(0);
    const old = invoke("tunnel", "init", "--reader", "nvda", ...options);
    expect(old.status).toBe(0);
    expect(old.stdout).toBe(canonical.stdout);
    expect(old.stderr).toContain("accesslint lab init");
    expect(existsSync(join(cwd, ".github"))).toBe(false);
    expect(invoke("tunnel", "--help").stdout).toContain("accesslint lab connect");
    expect(invoke("lab", "connect", "--help").stdout).not.toContain("--repository");
    expect(invoke("scan", "--help").stdout).not.toContain("--update-snapshot");
    const browserHelp = invoke("browser", "--help").stdout;
    expect(browserHelp).toContain("install");
    expect(browserHelp).not.toMatch(/ensure|stop/);
    for (const flag of ["-p", "--port"]) {
      const legacy = invoke("scan", flag, "65536", "--stdin", "--format", "json");
      expect(legacy.status).toBe(2);
      expect(legacy.stdout).toBe("");
      expect(legacy.stderr).toContain(`Deprecated: ${flag}. Use --cdp-port`);
      expect(legacy.stderr).toContain("65535");
    }
  });

  it("scopes project setup, read-only checks and target selection to --cwd", () => {
    const config = join(cwd, "accesslint.config.json");
    const preview = invoke(
      "--cwd",
      cwd,
      "init",
      "--dry-run",
      "-f",
      "json",
      "--dev-url",
      "http://localhost:4173",
    );
    expect(JSON.parse(preview.stdout).base.targets.dev.url).toBe("http://localhost:4173");
    expect(existsSync(config)).toBe(false);
    expect(invoke("init", "--yes", "--cwd=" + cwd).status).toBe(0);
    const before = readFileSync(config, "utf8");
    const doctor = invoke("doctor", "--format", "json");
    expect(JSON.parse(doctor.stdout).checks).toContainEqual(
      expect.objectContaining({ id: "config", status: "passed" }),
    );
    expect(readFileSync(config, "utf8")).toBe(before);
    const offline = (...args: string[]) =>
      spawnSync(process.execPath, [cli, ...args], {
        cwd,
        encoding: "utf8",
        env: { ...process.env, PATH: "" },
      });
    for (const args of [
      ["lab", "connect", "dev", "--reader", "nvda", "-R", "Demo/site"],
      ["lab", "connect", "--reader", "nvda"],
      ["tunnel", "--port", "5173", "--path", "/demo", "--repository", "Demo/site"],
      ["tunnel", "--url", "https://example.org/"],
    ]) {
      const result = offline(...args);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain("GitHub CLI (gh)");
      expect(result.stderr.includes("Deprecated")).toBe(args[0] === "tunnel");
      expect(result.stdout).toBe("");
    }
    writeFileSync(config, "{private");
    const bad = invoke("doctor", "--format=json");
    expect(bad.status).toBe(1);
    expect(JSON.parse(bad.stdout).ready).toBe(false);
    expect(bad.stdout).not.toContain("private");
  });

  it("rejects unsupported and ambiguous requests before side effects", () => {
    for (const args of [
      ["lab", "connect", "http://localhost:5173", "--yes"],
      ["lab", "connect", "--allow-all-get-routes=http://localhost:5173"],
      ["snapshot", "--force=checkout", "--name", "example"],
      ["lab", "connect", "--port", "5173", "http://localhost:5173"],
      ["init", "--dry-rnu"],
      ["lab", "init", "--port", "5173"],
      ["lab", "init", "--reader", "invalid"],
      ["snapshot", "page.html"],
      ["diff", "--snapshot", "main", "--base", "main"],
      ["diff", "--snapshot", "main", "--force"],
      ["diff", "--snapshot", "missing"],
      ["browser", "stop", "--cdp-port", "9234", "--all"],
    ]) {
      const result = invoke(...args);
      expect(result.status, args.join(" ")).toBe(2);
      expect(result.stdout).toBe("");
    }
    expect(existsSync(join(cwd, "accessibility-snapshots"))).toBe(false);
    expect(existsSync(join(cwd, "accesslint.config.json"))).toBe(false);
  });

  it("keeps the standalone Chrome JSON usable", () => {
    const env = { ...process.env, TMPDIR: cwd, TEMP: cwd, TMP: cwd };
    const old = spawnSync(process.execPath, [chrome, "stop", "--port", "49001"], {
      env,
      encoding: "utf8",
    });
    const current = spawnSync(process.execPath, [cli, "browser", "stop", "--cdp-port", "49001"], {
      env,
      encoding: "utf8",
    });
    expect(current.status).toBe(0);
    expect(old.status).toBe(0);
    expect(old.stderr).toContain("Deprecated: accesslint-chrome stop");
    expect(current.stderr).toContain("Deprecated: accesslint browser stop");
    expect(JSON.parse(current.stdout)).toEqual({ ok: true, stopped: [] });
    expect(old.stdout).toBe(current.stdout);
  });

  it("separates capture, read-only comparisons and legacy updates", () => {
    const page = join(cwd, "page.html");
    const path = join(cwd, "accessibility-snapshots", "checkout.json");
    const history = join(cwd, "accessibility-snapshots", ".history.ndjson");
    const html =
      '<html lang="en"><title>Demo</title><main><h1>Checkout</h1><img src="item"></main></html>';
    const save = (...extra: string[]) =>
      invoke("snapshot", "page.html", "--name", "checkout", "-f", "json", ...extra);
    const compare = () => invoke("diff", "page.html", "--snapshot", "checkout", "-f", "json");
    writeFileSync(page, html);
    const dry = save("--dry-run");
    expect(dry.status, dry.stderr).toBe(0);
    expect(JSON.parse(dry.stdout).written).toBe(false);
    expect(existsSync(path)).toBe(false);
    const captured = save();
    expect(captured.status, captured.stderr).toBe(0);
    expect(JSON.parse(captured.stdout).violationCount).toBeGreaterThan(0);
    const before = readFileSync(path, "utf8");
    const events = readFileSync(history, "utf8");
    expect(save().status).toBe(2);
    writeFileSync(page, html.replace('<img src="item">', ""));
    const fixed = compare();
    expect(fixed.status, fixed.stderr).toBe(0);
    expect(JSON.parse(fixed.stdout).fixed.length).toBeGreaterThan(0);
    writeFileSync(page, html.replace('<img src="item">', "<button></button>"));
    const changed = compare();
    expect(changed.status, changed.stderr).toBe(1);
    expect(JSON.parse(changed.stdout).violations.length).toBeGreaterThan(0);
    expect(readFileSync(path, "utf8")).toBe(before);
    expect(readFileSync(history, "utf8")).toBe(events);
    expect(save("--force").status).toBe(0);
    expect(readFileSync(path, "utf8")).not.toBe(before);
    writeFileSync(page, html);
    const legacy = invoke(
      "scan",
      "page.html",
      "--snapshot",
      "checkout",
      "--update-snapshot",
      "--wait-timeout=5000",
      "-f",
      "json",
    );
    expect(legacy.status, legacy.stderr).toBe(0);
    expect(legacy.stderr).toContain("snapshot --name");
    expect(legacy.stderr).toContain("--timeout");
    expect(JSON.parse(legacy.stdout).violations).toEqual([]);
    expect(readFileSync(path, "utf8")).toBe(before);
  }, 45000);
});
