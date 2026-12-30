import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { initTunnelWorkflow } from "./tunnel-workflow.js";
import { prepareGithub, waitForDispatch } from "./github-dispatch.js";

const repo = "Example/site";
const signal = AbortSignal.timeout(60000);
const request_id = randomUUID();
const base = "repos/" + repo;
const path = "/api/v1/nvda_tunnels/" + randomUUID() + "/dispatch_run";
const sha = "c".repeat(40);
const run = { workflow_run_id: 9001 };
const actor = { id: 400, login: "test-user", type: "User" };
const project = {
  id: 401,
  full_name: repo,
  owner: { id: 402 },
  default_branch: "trunk",
  visibility: "private",
};
const caller = {
  state: "active",
  name: "accesslint-lab",
  path: ".github/workflows/accesslint-lab.yml",
};
const voiceoverSha = "a".repeat(40);
const yaml = (await initTunnelWorkflow({ cwd: process.cwd(), dryRun: true, sha })).replace(
  sha,
  voiceoverSha,
);
const contents = (yaml: string) => ({
  type: "file",
  path: caller.path,
  encoding: "base64",
  content: Buffer.from(yaml).toString("base64"),
});

afterEach(() => vi.unstubAllGlobals());

function cli(...responses: object[]) {
  const api = vi.fn(async (_path: string, _signal: AbortSignal, _body?: object) =>
    responses.shift(),
  );
  return api;
}

it.each(["voiceover", "nvda"] as const)(
  "binds %s to the developer, pinned caller and default branch",
  async (reader) => {
    const file = "accesslint-lab.yml";
    const api = cli(actor, project, caller, contents(yaml), run);
    const workflow = await prepareGithub(repo, reader, signal, api);
    expect(workflow.github).toEqual({
      full_name: repo,
      repository_id: 401,
      owner_id: 402,
      default_branch: "trunk",
      visibility: "private",
      workflow_sha: reader === "nvda" ? sha : voiceoverSha,
      actor_id: 400,
      actor: "test-user",
    });
    expect(api.mock.calls.map((args) => args[0])).toEqual([
      "user",
      base,
      base + "/actions/workflows/" + file,
      base + "/contents/" + caller.path + "?ref=trunk",
    ]);
    await expect(workflow.dispatch("bad", signal)).rejects.toThrow();
    await expect(workflow.dispatch(request_id, signal)).resolves.toBe(9001);
    expect(api.mock.calls.at(-1)).toEqual([
      base + "/actions/workflows/" + file + "/dispatches",
      expect.any(AbortSignal),
      { ref: "trunk", inputs: { request_id, reader } },
    ]);
  },
);

it("refuses drafts, moving refs and a different reusable workflow before dispatching", async () => {
  const pinned = yaml;
  for (const yaml of [
    pinned.replace(sha, "REVIEWED_SHA"),
    pinned.replace(sha, "main"),
    pinned.replace("if: inputs.reader == 'nvda'", "if: inputs.reader == 'voiceover'"),
    pinned.replace("if: inputs.reader == 'voiceover'", "if: always()"),
    pinned.replace("nvda-session.yml", "voiceover-session.yml"),
    pinned.replace("AccessLint/", "Other/"),
  ]) {
    const api = cli(actor, project, caller, contents(yaml));
    await expect(prepareGithub(repo, "nvda", signal, api)).rejects.toThrow("lab init --dry-run");
    expect(api.mock.calls.every((call) => call.length === 2)).toBe(true);
  }
});

it("rejects disabled workflows, renamed targets, bots, unpinned callers and insufficient access", async () => {
  for (const inputs of [
    [{ ...actor, type: "Bot" }, project, caller],
    [{ ...actor, login: undefined }, project, caller],
    [actor, { ...project, default_branch: 7 }, caller],
    [actor, { ...project, full_name: "Other/site" }, caller],
    [actor, { ...project, permissions: { push: false } }, caller],
    [actor, project, { ...caller, name: "Screen Reader Lab @ main" }],
    [actor, project, { ...caller, state: "disabled" }],
    [actor, project, { ...caller, path: ".github/workflows/other.yml" }],
  ]) {
    const api = cli(...inputs);
    await expect(prepareGithub(repo, "voiceover", signal, api)).rejects.toThrow();
    expect(api.mock.calls.every((call) => call.length === 2)).toBe(true);
  }
});

it.each(["claimed", "close", "dispatch", "uncertain"])(
  "handles %s without retrying a GitHub write",
  async (state) => {
    const api = cli(actor, project, caller, contents(yaml), state === "uncertain" ? {} : run, {});
    const workflow = await prepareGithub(repo, "voiceover", signal, api);
    const responses = [
      { action: "wait" },
      { action: "dispatch", request_id },
      { action: "queued" },
      { action: state, request_id },
    ];
    const post = vi.fn(async () => Response.json(responses.shift()));
    vi.stubGlobal("fetch", post);
    const result = waitForDispatch(
      workflow,
      path,
      "cli-token",
      signal,
      () => {},
      async () => undefined,
    );
    if (state === "dispatch" || state === "uncertain") await expect(result).rejects.toThrow();
    else await result;
    expect(api.mock.calls.filter((call) => call[0].endsWith("/dispatches"))).toHaveLength(1);
    const cancels = api.mock.calls.filter((call) => call[0].endsWith("/cancel"));
    expect(cancels.map((call) => call[0])).toEqual(
      ["close", "dispatch"].includes(state) ? [base + "/actions/runs/9001/cancel"] : [],
    );
  },
);

it("cancels a run returned after the developer stops the CLI", async () => {
  const stop = new AbortController();
  const api = cli(actor, project, caller, contents(yaml), {});
  const workflow = await prepareGithub(repo, "voiceover", stop.signal, api);
  api.mockImplementationOnce(async () => {
    stop.abort();
    return run;
  });
  const post = vi.fn(async () => Response.json({ action: "dispatch", request_id }));
  vi.stubGlobal("fetch", post);
  await expect(
    waitForDispatch(workflow, path, "cli-token", stop.signal, vi.fn()),
  ).rejects.toThrow();
  expect(post).toHaveBeenCalledTimes(1);
  expect(api.mock.calls.slice(4).map(([endpoint]) => endpoint)).toEqual([
    base + "/actions/workflows/accesslint-lab.yml/dispatches",
    base + "/actions/runs/9001/cancel",
  ]);
  expect(api.mock.calls.at(-1)?.[1].aborted).toBe(false);
});

it("warns when an interrupted dispatch has no run ID to cancel", async () => {
  const stop = new AbortController();
  const api = cli(actor, project, caller, contents(yaml));
  const workflow = await prepareGithub(repo, "voiceover", stop.signal, api);
  api.mockImplementationOnce(async () => {
    stop.abort();
    throw new Error("Interrupted");
  });
  vi.stubGlobal("fetch", async () => Response.json({ action: "dispatch", request_id }));
  const output = vi.fn();
  await expect(waitForDispatch(workflow, path, "cli-token", stop.signal, output)).rejects.toThrow();
  expect(output).toHaveBeenCalledWith(expect.stringContaining("Check GitHub Actions"));
  expect(api.mock.calls.slice(4).map(([endpoint]) => endpoint)).toEqual([
    base + "/actions/workflows/accesslint-lab.yml/dispatches",
  ]);
});

it("reports a run that ends before a worker connects", async () => {
  const api = cli(actor, project, caller, contents(yaml), run, { status: "completed" });
  const workflow = await prepareGithub(repo, "voiceover", signal, api);
  const responses = [
    { action: "dispatch", request_id },
    { action: "queued" },
    { action: "queued" },
  ];
  vi.stubGlobal("fetch", async () => Response.json(responses.shift()));
  const now = vi.spyOn(Date, "now");
  try {
    await expect(
      waitForDispatch(workflow, path, "cli-token", signal, vi.fn(), async () => {
        now.mockReturnValue(Date.now() + 16000);
      }),
    ).rejects.toThrow("stopped before claiming");
    expect(api.mock.calls.at(-1)?.[0]).toBe(base + "/actions/runs/9001");
  } finally {
    now.mockRestore();
  }
});
