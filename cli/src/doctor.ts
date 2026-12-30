import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { resolveChromePath } from "@accesslint/chrome";
import { defineCommand } from "citty";
import { requestedSession } from "./cdp.js";
import { loadConfig } from "./config.js";
import {
  checkGithubCli,
  checkGithubLogin,
  currentRepository,
  githubRepository,
  GitHubError,
  prepareWorkflow,
  validRepository,
} from "./github-dispatch.js";
import { loadCoreIIFE } from "./iife-source.js";
import {
  cdpArgs,
  cdpPort,
  outputArgs,
  printResult,
  readerArg,
  readerEnvironments,
  repoArg,
} from "./options.js";
import { type Reader } from "./tunnel-auth.js";
import {
  publishedRevisions,
  repositoryRoot,
  workflowPath,
  workflowRevision,
} from "./tunnel-workflow.js";

type Check = {
  id: string;
  status: "passed" | "missing" | "unavailable" | "skipped" | "invalid";
  message: string;
};

function report(args: { format: string; pretty: boolean }, checks: Check[], reader?: Reader) {
  const ready = checks.every(({ status }) => status === "passed" || status === "skipped");
  const environment = reader && readerEnvironments[reader];
  const lines = checks.map((c) => `${c.status}  ${c.id}  ${c.message}`);
  if (environment) lines.unshift(environment.label);
  printResult(
    args,
    { ready, reader, platform: environment?.platform, browser: environment?.browser, checks },
    lines.join("\n"),
  );
  process.exitCode = ready ? 0 : 1;
}

export const doctorCommand = defineCommand({
  meta: { name: "doctor", description: "Check local audit prerequisites without launching Chrome" },
  args: { ...outputArgs, ...cdpArgs },
  async run({ args }) {
    const port = cdpPort(args["cdp-port"]);
    const checks: Check[] = [];
    try {
      const config = await loadConfig(process.cwd());
      if (
        config &&
        ((config.default && !Object.hasOwn(config.targets, config.default)) ||
          Object.values(config.targets).some(
            (t) => typeof t?.url !== "string" || !/^https?:\/\//i.test(t.url),
          ))
      )
        throw new Error();
      checks.push({
        id: "config",
        status: config ? "passed" : "skipped",
        message: config
          ? `${Object.keys(config.targets).length} configured targets`
          : "Optional. Run accesslint init to add named targets.",
      });
    } catch {
      checks.push({
        id: "config",
        status: "invalid",
        message:
          "Check accesslint.config.json and its local overlay, target URLs and default target.",
      });
    }
    try {
      execFileSync("git", ["--version"], { stdio: "ignore" });
      checks.push({ id: "git", status: "passed", message: "Git is installed." });
    } catch {
      checks.push({
        id: "git",
        status: "missing",
        message: "Install Git for revision comparisons.",
      });
    }
    try {
      const engine = loadCoreIIFE();
      if (!engine.bytes) throw new Error();
      checks.push({ id: "engine", status: "passed", message: engine.version });
    } catch {
      checks.push({
        id: "engine",
        status: "unavailable",
        message: "Reinstall @accesslint/cli with @accesslint/core.",
      });
    }
    try {
      const session = await requestedSession({ host: args.host, port });
      const message = session
        ? `Chrome debugging endpoint available at ${session.host}:${session.port}.`
        : `Found Chrome at ${await resolveChromePath(false)}`;
      checks.push({ id: "chrome", status: "passed", message });
    } catch (error) {
      const endpoint = args.host || port || process.env.ACCESSLINT_CDP_PORT !== undefined;
      checks.push({
        id: "chrome",
        status: endpoint
          ? "unavailable"
          : process.env.CHROME_PATH !== undefined
            ? "invalid"
            : "missing",
        message:
          error instanceof Error
            ? error.message
            : "Run accesslint browser install or set CHROME_PATH.",
      });
    }
    report(args, checks);
  },
});

async function localWorkflow(reader: Reader, release?: string): Promise<Check> {
  const id = "workflow.local";
  let root;
  try {
    root = repositoryRoot(process.cwd());
  } catch {
    return {
      id,
      status: "unavailable",
      message: "Run from a Git checkout to inspect the local workflow.",
    };
  }
  try {
    const yaml = await readFile(join(root, workflowPath), "utf8");
    const sha = workflowRevision(yaml, reader);
    if (!sha)
      return {
        id,
        status: "invalid",
        message: `Check ${workflowPath} against accesslint lab init --dry-run. Rerun accesslint lab init to upgrade an unmodified draft after release.`,
      };
    if (release && release !== sha)
      return {
        id,
        status: "invalid",
        message: `Update ${workflowPath} to the published revision.`,
      };
    return { id, status: "passed", message: workflowPath };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      return { id, status: "missing", message: "Run accesslint lab init." };
    return { id, status: "unavailable", message: `Could not read ${workflowPath}.` };
  }
}

export async function labChecks(reader: Reader, repo?: string) {
  if (repo !== undefined && !validRepository(repo)) throw new Error("Specify --repo OWNER/REPO.");
  const signal = AbortSignal.timeout(60000);
  const checks: Check[] = [];
  const revisions = await publishedRevisions().catch(() => undefined);
  const release = revisions?.[reader];
  checks.push(
    release
      ? { id: "runner.release", status: "passed", message: release }
      : {
          id: "runner.release",
          status: "unavailable",
          message:
            "Could not verify both runner releases. Check connectivity and release availability.",
        },
  );
  checks.push(await localWorkflow(reader, release));
  const steps = ["github.cli", "github.auth", "github.repository", "workflow.remote"];
  let step = 0;
  function passed(message: string) {
    checks.push({ id: steps[step++], status: "passed", message });
  }
  try {
    await checkGithubCli(signal);
    passed("GitHub CLI is installed.");
    await checkGithubLogin(signal);
    passed("Signed in to GitHub.com.");
    const project = await githubRepository(repo ?? (await currentRepository(signal)), signal);
    if (project.repo.permissions?.push !== true)
      throw new GitHubError("Could not verify repository write access.");
    passed(project.repository);
    const { github } = await prepareWorkflow(project, reader, signal);
    if (release && github.workflow_sha !== release)
      throw new GitHubError("Update the default branch workflow to the published revision.");
    passed(`Active on ${github.default_branch} at ${github.workflow_sha}`);
  } catch (error) {
    const message = error instanceof GitHubError ? error.message : "Could not verify GitHub data.";
    const missing = step === 0 || (error instanceof GitHubError && error.status === "404");
    checks.push({ id: steps[step], status: missing ? "missing" : "unavailable", message });
    for (const id of steps.slice(step + 1))
      checks.push({ id, status: "skipped", message: `Requires ${steps[step]}.` });
  }
  return checks;
}

export const labDoctorCommand = defineCommand({
  meta: {
    name: "doctor",
    description:
      "Check the runner release, GitHub CLI, repository access and workflows without dispatching",
  },
  args: { reader: readerArg, repo: repoArg, ...outputArgs },
  async run({ args }) {
    const reader = args.reader;
    if (reader !== "voiceover" && reader !== "nvda")
      throw new Error("Choose --reader voiceover or --reader nvda.");
    report(args, await labChecks(reader, args.repo), reader);
  },
});
