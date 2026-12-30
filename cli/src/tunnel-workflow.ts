import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineCommand } from "citty";
import { outputArgs, deprecated } from "./options.js";
import { origin, type Reader } from "./tunnel-auth.js";

export const workflowName = "accesslint-lab";
export const workflowFile = workflowName + ".yml";
export const workflowPath = ".github/workflows/" + workflowFile;

const releaseUrl = origin + "/api/v1/screen-reader-lab";
const draftRevision = "REVIEWED_SHA";
type Revisions = Record<Reader, string>;

function validateRevision(sha: unknown): string {
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha))
    throw new Error("Expected a full 40-character lowercase Git commit SHA for the workflow.");
  return sha;
}

export async function publishedRevisions(): Promise<Revisions | undefined> {
  let versions;
  try {
    const response = await fetch(releaseUrl, {
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return;
    versions = await response.json();
  } catch {
    return;
  }
  if (
    versions?.dispatch !== "cli" ||
    versions.workflow_sha === undefined ||
    versions.nvda_workflow_sha === undefined
  )
    return;
  return {
    voiceover: validateRevision(versions.workflow_sha),
    nvda: validateRevision(versions.nvda_workflow_sha),
  };
}

function workflowYaml(revisions?: Revisions) {
  return `name: ${workflowName}

on:
  workflow_dispatch:
    inputs:
      reader:
        description: Screen reader
        required: true
        type: choice
        options:
          - voiceover
          - nvda
      request_id:
        description: Screen Reader Lab request ID
        required: true
        type: string

permissions:
  contents: read
  id-token: write

jobs:
  voiceover:
    if: inputs.reader == 'voiceover'
    uses: AccessLint/screen-reader-lab/.github/workflows/voiceover-session.yml@${revisions?.voiceover ?? draftRevision}
    with:
      request_id: \${{ inputs.request_id }}
  nvda:
    if: inputs.reader == 'nvda'
    uses: AccessLint/screen-reader-lab/.github/workflows/nvda-session.yml@${revisions?.nvda ?? draftRevision}
    with:
      request_id: \${{ inputs.request_id }}
`;
}

export function workflowRevision(yaml: string, reader: Reader) {
  const normalized = yaml.replaceAll("\r\n", "\n").trimEnd();
  const voiceover = /voiceover-session\.yml@([a-f0-9]{40})/.exec(normalized)?.[1];
  const nvda = /nvda-session\.yml@([a-f0-9]{40})/.exec(normalized)?.[1];
  if (!voiceover || !nvda) return;
  const revisions = { voiceover, nvda };
  if (normalized === workflowYaml(revisions).trimEnd()) return revisions[reader];
}

export function repositoryRoot(cwd: string) {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trimEnd();
  } catch {
    throw new Error("Run accesslint lab init inside a Git checkout or use --dry-run.");
  }
}

async function ensureDirectory(path: string) {
  try {
    await mkdir(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    if (!(await lstat(path)).isDirectory()) {
      throw new Error(`Expected a directory at ${path}. Refusing to follow a symlink.`);
    }
  }
}

async function writeWorkflow(file: string, destination: string, yaml: string) {
  try {
    await writeFile(destination, yaml, { flag: "wx" });
    return "Created";
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const info = await lstat(destination);
  if (info.isFile() && info.nlink === 1) {
    const current = (await readFile(destination, "utf8")).replaceAll("\r\n", "\n");
    if (current === yaml) return "Unchanged";
    if (current === workflowYaml()) {
      const temp = destination + "." + randomUUID();
      await writeFile(temp, yaml, { flag: "wx", mode: info.mode });
      try {
        await rename(temp, destination);
      } catch (error) {
        await unlink(temp);
        throw error;
      }
      return "Updated";
    }
  }
  throw new Error(
    `${file} already exists. Use --dry-run to review the suggested workflow.\nNo files were overwritten.`,
  );
}

export async function initTunnelWorkflow(options: { cwd: string; sha?: string; dryRun?: boolean }) {
  const root = options.dryRun ? undefined : repositoryRoot(options.cwd);
  const revisions =
    options.sha === undefined
      ? await publishedRevisions()
      : { voiceover: validateRevision(options.sha), nvda: options.sha };
  const yaml = workflowYaml(revisions);
  if (root === undefined) return yaml;

  await ensureDirectory(join(root, ".github"));
  await ensureDirectory(join(root, ".github", "workflows"));
  const result = await writeWorkflow(workflowPath, join(root, workflowPath), yaml);
  if (!revisions) {
    return (
      `${result} draft ${workflowPath}.\n` +
      `Both reader revisions are required. Keep this draft local until both ${draftRevision} values are pinned.\n` +
      `Run accesslint lab init again after release to update the unmodified draft.\n`
    );
  }
  if (result === "Unchanged")
    return `${workflowPath} is already up to date. Make sure it is on the default branch.\n`;
  return `${result} ${workflowPath}. Review both revisions and merge the workflow into the default branch before connecting.\n`;
}

export const tunnelInitCommand = defineCommand({
  meta: {
    name: "init",
    description: "Create one GitHub Actions workflow for VoiceOver and NVDA",
  },
  args: {
    ...outputArgs,
    reader: { type: "string", description: "Deprecated. Setup includes both readers" },
    "dry-run": { type: "boolean", description: "Print the workflow YAML without writing files" },
    "workflow-sha": {
      type: "string",
      description: "Use a reviewed commit containing both reusable workflows",
    },
  },
  async run({ args }) {
    if (args.reader !== undefined) {
      if (args.reader !== "voiceover" && args.reader !== "nvda")
        throw new Error("Use accesslint lab init to set up both readers.");
      deprecated("init --reader", "accesslint lab init for both readers");
    }
    const result = await initTunnelWorkflow({
      cwd: process.cwd(),
      dryRun: args["dry-run"],
      sha: args["workflow-sha"],
    });
    if (args.format === "json") {
      const data = args["dry-run"]
        ? { path: workflowPath, yaml: result }
        : { path: workflowPath, message: result.trim() };
      console.log(JSON.stringify(data, null, args.pretty ? 2 : 0));
    } else process.stdout.write(result);
  },
});
