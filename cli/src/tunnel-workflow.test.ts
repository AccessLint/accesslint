import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initTunnelWorkflow, workflowPath, workflowRevision } from "./tunnel-workflow.js";

const voiceover = "a".repeat(40);
const nvda = "b".repeat(40);
const exitCode = process.exitCode;
let root: string;
let cwd: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "accesslint-workflow-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  cwd = join(root, "app");
  mkdirSync(cwd);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ dispatch: "cli", workflow_sha: voiceover, nvda_workflow_sha: nvda }),
    ),
  );
});

afterEach(() => {
  process.exitCode = exitCode;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it("creates one pinned workflow at the Git root without staging it", async () => {
  const preview = await initTunnelWorkflow({ cwd, dryRun: true });
  expect(preview).toContain("name: accesslint-lab");
  expect(preview).toContain("type: choice");
  expect(preview).toContain("request_id: ${{ inputs.request_id }}");
  expect(preview).not.toMatch(/secrets|checkout|pull_request|push:|https?:|localhost/);
  for (const reader of ["voiceover", "nvda"] as const) {
    const sha = reader === "nvda" ? nvda : voiceover;
    expect(preview).toContain(
      `  ${reader}:\n    if: inputs.reader == '${reader}'\n    uses: AccessLint/screen-reader-lab/.github/workflows/${reader}-session.yml@${sha}`,
    );
    expect(workflowRevision(preview.replaceAll("\n", "\r\n"), reader)).toBe(sha);
  }
  expect(await initTunnelWorkflow({ cwd })).toContain(workflowPath);
  expect(readFileSync(join(root, workflowPath), "utf8")).toBe(preview);
  expect(await initTunnelWorkflow({ cwd })).toContain("already up to date");
  expect(existsSync(join(cwd, ".github"))).toBe(false);
  expect(execFileSync("git", ["diff", "--cached", "--name-only"], { cwd })).toHaveLength(0);
});

it.each([
  { workflow_sha: voiceover },
  { dispatch: "cli", workflow_sha: voiceover },
  { dispatch: "cli", nvda_workflow_sha: nvda },
])("keeps a draft local until both pins are available for %o", async (release) => {
  vi.stubGlobal("fetch", async () => Response.json(release));
  const path = join(root, workflowPath);
  const preview = await initTunnelWorkflow({ cwd, dryRun: true });
  expect(existsSync(path)).toBe(false);
  expect(await initTunnelWorkflow({ cwd })).toContain("draft");
  expect(readFileSync(path, "utf8")).toBe(preview);
  expect(preview.match(/@REVIEWED_SHA/g)).toHaveLength(2);
  expect(workflowRevision(preview, "nvda")).toBeUndefined();
  vi.stubGlobal("fetch", async () =>
    Response.json({ dispatch: "cli", workflow_sha: voiceover, nvda_workflow_sha: nvda }),
  );
  expect(await initTunnelWorkflow({ cwd })).toContain("Updated");
  expect(workflowRevision(readFileSync(path, "utf8"), "nvda")).toBe(nvda);
});

it("can scaffold offline and never overwrites edits to a draft", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new Error("offline");
  });
  const options = { cwd } as const;
  const path = join(root, ".github/workflows/accesslint-lab.yml");
  expect(await initTunnelWorkflow(options)).toContain("draft");
  const edited = readFileSync(path, "utf8").replace("request ID", "request identifier");
  writeFileSync(path, edited);
  await expect(initTunnelWorkflow({ ...options, sha: nvda })).rejects.toThrow("already exists");
  expect(readFileSync(path, "utf8")).toBe(edited);
});

it("accepts a reviewed offline revision and preserves edited workflows", async () => {
  const options = { cwd, sha: nvda } as const;
  await initTunnelWorkflow(options);
  const path = join(root, ".github/workflows/accesslint-lab.yml");
  writeFileSync(path, "custom workflow");
  await expect(initTunnelWorkflow(options)).rejects.toThrow("already exists");
  expect(readFileSync(path, "utf8")).toBe("custom workflow");
  expect(fetch).not.toHaveBeenCalled();
});

it("rejects invalid release data and command line refs before writing", async () => {
  for (const sha of ["main", nvda + "\n", "b".repeat(39), ""]) {
    await expect(initTunnelWorkflow({ cwd, sha })).rejects.toThrow("commit SHA");
  }
  vi.stubGlobal("fetch", async () =>
    Response.json({ dispatch: "cli", workflow_sha: voiceover, nvda_workflow_sha: [nvda] }),
  );
  await expect(initTunnelWorkflow({ cwd })).rejects.toThrow("commit SHA");
  expect(existsSync(join(root, ".github"))).toBe(false);
});

it("refuses to write through a linked workflow directory", async () => {
  mkdirSync(join(root, ".github"));
  symlinkSync(cwd, join(root, ".github/workflows"), "junction");
  await expect(initTunnelWorkflow({ cwd, sha: nvda })).rejects.toThrow("symlink");
  expect(existsSync(join(cwd, "accesslint-lab.yml"))).toBe(false);
});
