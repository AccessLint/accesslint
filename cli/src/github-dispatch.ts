import { execFile } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { postJson, type Reader } from "./tunnel-auth.js";
import { workflowRevision, workflowFile, workflowName, workflowPath } from "./tunnel-workflow.js";

export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function validRepository(value: string) {
  return (
    /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(value) &&
    !value.endsWith("/.") &&
    !value.endsWith("/..")
  );
}

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status?: string,
  ) {
    super(message);
  }
}

const installGithub = [
  "AccessLint tunnel requires GitHub CLI (gh). Install it and make sure it is on PATH.",
  "",
  "  macOS    brew install gh",
  "  Windows  winget install --id GitHub.cli --source winget",
  "  Linux    https://cli.github.com/",
  "",
  "Then run gh auth login.",
].join("\n");

function gh(args: string[], signal: AbortSignal, failure: string, body?: object) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      "gh",
      args,
      {
        signal,
        timeout: 15000,
        maxBuffer: 256 * 1024,
        windowsHide: true,
        env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" },
      },
      (error, stdout, stderr) => {
        if (error?.code === "ENOENT") reject(new GitHubError(installGithub));
        else if (error?.code === "EACCES")
          reject(new GitHubError("Cannot execute gh. Check the GitHub CLI permissions on PATH."));
        else if (error) reject(new GitHubError(failure, stderr?.match(/\(HTTP ([45]\d\d)\)/)?.[1]));
        else resolve(stdout.trim());
      },
    );
    child.stdin?.on("error", reject);
    child.stdin?.end(body ? JSON.stringify(body) : undefined);
  });
}

export async function checkGithubCli(signal: AbortSignal) {
  await gh(["--version"], signal, "Could not run gh --version.");
}

export async function checkGithubLogin(signal: AbortSignal) {
  await gh(
    ["auth", "status", "--active", "--hostname", "github.com"],
    signal,
    "Could not verify your GitHub.com login. Check gh auth status and sign in with gh auth login.",
  );
}

export async function currentRepository(signal: AbortSignal) {
  const result = JSON.parse(
    await gh(
      ["repo", "view", "--json", "nameWithOwner"],
      signal,
      "Could not detect the GitHub repository. Run from a checkout or specify --repo OWNER/REPO.",
    ),
  );
  if (typeof result.nameWithOwner !== "string" || !validRepository(result.nameWithOwner)) {
    throw new GitHubError("Specify --repo OWNER/REPO.");
  }
  return result.nameWithOwner as string;
}

async function githubApi(path: string, signal: AbortSignal, body?: object) {
  const args = ["api", "--hostname", "github.com", "-H", "X-GitHub-Api-Version: 2026-03-10"];
  if (body) args.push("--method", "POST", "--input", "-");
  let failure = "Could not read the GitHub Actions run. Check your Actions permissions.";
  if (path === "user") failure = "Could not read your GitHub account. Check gh auth status.";
  else if (path.includes("/contents/.github/workflows/"))
    failure =
      "Could not read the workflow on the default branch. Check repository contents access.";
  else if (!path.includes("/actions/"))
    failure = "Could not read the repository. Check --repo and your GitHub access.";
  else if (path.endsWith("/dispatches"))
    failure =
      "Could not confirm the run. Check Actions and your workflow permissions before trying again.";
  const result = await gh([...args, path], signal, failure, body);
  return result ? JSON.parse(result) : {};
}

function id(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

async function readRevision(
  reader: Reader,
  base: string,
  branch: string,
  signal: AbortSignal,
  api: typeof githubApi,
) {
  const path = workflowPath;
  const file = await api(`${base}/contents/${path}?ref=${encodeURIComponent(branch)}`, signal);
  if (
    file.type !== "file" ||
    file.path !== path ||
    file.encoding !== "base64" ||
    typeof file.content !== "string"
  ) {
    throw new GitHubError(`Could not read ${path} on the default branch.`);
  }
  const yaml = Buffer.from(file.content, "base64").toString("utf8");
  const sha = workflowRevision(yaml, reader);
  if (!sha) {
    throw new GitHubError(
      `${path} must match the pinned workflow for both readers. Check accesslint lab init --dry-run and merge the reviewed file into the default branch.`,
    );
  }
  return sha;
}

export async function githubRepository(repository: string, signal: AbortSignal, api = githubApi) {
  if (!validRepository(repository)) throw new GitHubError("Invalid GitHub repository.");
  const base = "repos/" + repository;
  const [actor, repo] = await Promise.all([api("user", signal), api(base, signal)]);
  if (
    actor.type !== "User" ||
    !id(actor.id) ||
    typeof actor.login !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(actor.login) ||
    typeof repo.full_name !== "string" ||
    repo.full_name.toLowerCase() !== repository.toLowerCase() ||
    !id(repo.id) ||
    !id(repo.owner?.id) ||
    typeof repo.default_branch !== "string" ||
    !repo.default_branch ||
    repo.archived ||
    repo.disabled ||
    !["private", "public", "internal"].includes(repo.visibility) ||
    repo.permissions?.push === false
  ) {
    throw new GitHubError(`Check your GitHub account and write access to ${repository}.`);
  }
  return { actor, repo, repository };
}

export async function prepareGithub(
  repository: string,
  reader: Reader,
  signal: AbortSignal,
  api = githubApi,
) {
  return prepareWorkflow(await githubRepository(repository, signal, api), reader, signal, api);
}

export async function prepareWorkflow(
  { actor, repo, repository }: Awaited<ReturnType<typeof githubRepository>>,
  reader: Reader,
  signal: AbortSignal,
  api = githubApi,
) {
  const base = "repos/" + repository;
  const workflow = base + "/actions/workflows/" + workflowFile;
  const caller = await api(workflow, signal).catch((error) => {
    if (!(error instanceof GitHubError)) throw error;
    if (error.status === "404") {
      throw new GitHubError(
        `GitHub could not find ${workflowPath} in ${repository} (HTTP 404).\n` +
          "If missing, run accesslint lab init in that checkout. Keep drafts local until pinned, then merge into the default branch.\n" +
          "If already merged, check Actions permissions.",
        "404",
      );
    }
    throw new GitHubError(
      `Could not read ${workflowPath} in ${repository}. Check Actions permissions.`,
    );
  });
  if (caller.path !== workflowPath || caller.state !== "active" || caller.name !== workflowName)
    throw new GitHubError(
      `Check that ${workflowFile} in ${repository} is active and named ${workflowName}.`,
    );
  const sha = await readRevision(reader, base, repo.default_branch, signal, api);
  const github = {
    full_name: repo.full_name as string,
    repository_id: repo.id,
    owner_id: repo.owner.id,
    visibility: repo.visibility as string,
    default_branch: repo.default_branch as string,
    workflow_sha: sha,
    actor: actor.login as string,
    actor_id: actor.id,
  };
  return {
    github,
    async dispatch(requestId: string, stop: AbortSignal) {
      if (!uuid.test(requestId)) throw new GitHubError("Invalid session request.");
      stop.throwIfAborted();
      const run = await api(workflow + "/dispatches", AbortSignal.timeout(16000), {
        ref: github.default_branch,
        inputs: { request_id: requestId, reader },
      });
      if (!id(run.workflow_run_id))
        throw new GitHubError("Could not confirm the run. Check Actions before trying again.");
      return run.workflow_run_id;
    },
    async completed(runId: number, stop: AbortSignal) {
      const run = await api(base + "/actions/runs/" + runId, stop);
      return run.status === "completed";
    },
    async cancel(runId: number) {
      await api(base + "/actions/runs/" + runId + "/cancel", AbortSignal.timeout(8000), {});
    },
  };
}

export async function waitForDispatch(
  workflow: Awaited<ReturnType<typeof prepareGithub>>,
  path: string,
  token: string,
  signal: AbortSignal,
  output: (message: string) => void,
  pause: (ms: number, value: undefined, options: { signal: AbortSignal }) => Promise<void> = delay,
) {
  let runId: number | undefined;
  let nextCheck = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const next = await postJson(path, {}, signal, token);
      if (next.action === "close") return;
      if (next.action === "claimed" && runId) {
        runId = undefined;
        return;
      }
      if (
        next.action === "dispatch" &&
        !runId &&
        typeof next.request_id === "string" &&
        uuid.test(next.request_id)
      ) {
        signal.throwIfAborted();
        try {
          runId = await workflow.dispatch(next.request_id, signal);
        } catch (error) {
          if (signal.aborted)
            output(
              "The launch was interrupted. Check GitHub Actions for a run before trying again.",
            );
          throw error;
        }
        output(
          "Run started: https://github.com/" + workflow.github.full_name + "/actions/runs/" + runId,
        );
        signal.throwIfAborted();
        const result = await postJson(
          path,
          { request_id: next.request_id, run_id: runId },
          signal,
          token,
        );
        if (result.action !== "queued") throw new GitHubError("Run registration failed.");
        nextCheck = Date.now() + 15000;
      } else if (next.action === "queued" && runId) {
        if (Date.now() >= nextCheck) {
          if (await workflow.completed(runId, signal)) {
            runId = undefined;
            throw new GitHubError(
              "The workflow stopped before claiming the session. Check Actions.",
            );
          }
          nextCheck = Date.now() + 15000;
        }
      } else if (next.action !== "wait" || runId) {
        throw new GitHubError("Unexpected dispatch state.");
      }
      await pause(2000, undefined, { signal });
    }
  } finally {
    if (runId) {
      try {
        await workflow.cancel(runId);
      } catch {
        output("Could not confirm cancellation. Check the run in GitHub Actions.");
      }
    }
  }
}
