import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCommand } from "citty";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { labDoctorCommand } from "./doctor.js";
import { initTunnelWorkflow, workflowPath } from "./tunnel-workflow.js";

const { execFile, execFileSync } = vi.hoisted(() => ({ execFile: vi.fn(), execFileSync: vi.fn() }));
vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  execFile,
  execFileSync,
}));
const before = process.exitCode;
const sha = "b".repeat(40);
let cwd: string;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "accesslint-doctor-"));
  execFileSync.mockReturnValue(cwd);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ dispatch: "cli", workflow_sha: "a".repeat(40), nvda_workflow_sha: sha }),
    ),
  );
});
afterEach(() => {
  process.exitCode = before;
  rmSync(cwd, { recursive: true, force: true });
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function githubResponse(body: unknown, code?: string) {
  execFile.mockImplementationOnce((_cmd, _args, _opts, done) => {
    done(code ? { code } : null, JSON.stringify(body), "private error");
    return {};
  });
}

async function inspect() {
  const output = vi.spyOn(console, "log").mockImplementation(() => {});
  await runCommand(labDoctorCommand, {
    rawArgs: ["--reader", "nvda", "--repo", "Demo/site", "--format", "json"],
  });
  const text = String(output.mock.calls[0][0]);
  expect(text).not.toMatch(/private error|secret token/);
  expect(
    execFile.mock.calls.every(
      ([file, args]) => file === "gh" && !args.includes("--method") && !args.includes("--input"),
    ),
  ).toBe(true);
  return JSON.parse(text);
}

it("checks each prerequisite without authorizing a tunnel or creating an Actions run", async () => {
  await initTunnelWorkflow({ cwd });
  const yaml = await initTunnelWorkflow({ cwd, dryRun: true });
  githubResponse("version");
  githubResponse("secret token");
  githubResponse({ type: "User", login: "example", id: 1 });
  githubResponse({
    id: 2,
    full_name: "Demo/site",
    owner: { id: 3 },
    visibility: "private",
    permissions: { push: true },
    default_branch: "main",
  });
  githubResponse({ name: "accesslint-lab", path: workflowPath, state: "active" });
  githubResponse({
    type: "file",
    path: workflowPath,
    encoding: "base64",
    content: Buffer.from(yaml).toString("base64"),
  });
  const report = await inspect();
  expect(process.exitCode).toBe(0);
  expect(report).toMatchObject({
    reader: "nvda",
    platform: "windows",
    browser: "chrome",
    ready: true,
  });
  expect(report.checks.map((c: { id: string }) => c.id)).toEqual([
    "runner.release",
    "workflow.local",
    "github.cli",
    "github.auth",
    "github.repository",
    "workflow.remote",
  ]);
  expect(execFile).toHaveBeenCalledTimes(6);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("reports independent blockers when gh and a published pin are missing", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ dispatch: "cli", workflow_sha: sha })),
  );
  githubResponse("secret token", "ENOENT");
  const report = await inspect();
  expect(process.exitCode).toBe(1);
  expect(report.ready).toBe(false);
  expect(report.checks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: "github.cli", status: "missing" }),
      expect.objectContaining({ id: "github.auth", status: "skipped" }),
      expect.objectContaining({ id: "workflow.local", status: "missing" }),
      expect.objectContaining({ id: "runner.release", status: "unavailable" }),
    ]),
  );
  expect(execFile).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
});
