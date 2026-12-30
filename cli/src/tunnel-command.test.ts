import { renderUsage, runCommand } from "citty";
import { afterEach, expect, it, vi } from "vitest";
import { labTarget, tunnelCommand } from "./tunnel.js";

const execFile = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execFile }));

const exitCode = process.exitCode;

afterEach(() => {
  process.exitCode = exitCode;
  execFile.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function githubReply(code?: string | number, body?: object, stderr = "") {
  execFile.mockImplementationOnce((_file, _args, _options, done) => {
    done(
      code ? { code, message: "private error" } : null,
      body ? JSON.stringify(body) : "private output",
      stderr,
    );
    return {};
  });
}

async function failedTunnel(...rawArgs: string[]) {
  const output = vi.spyOn(console, "error").mockImplementation(() => {});
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await runCommand(tunnelCommand, { rawArgs });
  expect(process.exitCode).toBe(2);
  expect(fetch).not.toHaveBeenCalled();
  expect(execFile.mock.calls[0].slice(0, 2)).toEqual([
    "gh",
    ["auth", "status", "--active", "--hostname", "github.com"],
  ]);
  const messages = output.mock.calls.flat().join("\n");
  expect(messages).not.toMatch(/private (output|error)/);
  return messages;
}

it("explains foreground use and the system dependency without running gh for help", async () => {
  const help = await renderUsage(tunnelCommand);
  expect(help).toContain("Requires GitHub CLI (gh)");
  expect(help).toContain("foreground");
  expect(help).toContain("Ctrl+C");
  expect(execFile).not.toHaveBeenCalled();
});

it("explains installation before requesting access to a local service", async () => {
  githubReply("ENOENT");
  const messages = await failedTunnel("--reader", "nvda", "--port", "5173", "--repo", "Demo/site");
  expect(messages).toContain("brew install gh");
  expect(messages).toContain("winget install --id GitHub.cli");
  expect(messages).toContain("https://cli.github.com/");
  expect(messages).toContain("gh auth login");
  expect(messages).not.toContain("GET routes");
  expect(execFile).toHaveBeenCalledTimes(1);
});

it("checks sign-in before trying to infer the current repository", async () => {
  githubReply(1);
  const messages = await failedTunnel("--url", "https://example.org/");
  expect(messages).toContain("gh auth login");
  expect(messages).not.toContain("brew install");
  expect(execFile).toHaveBeenCalledTimes(1);
});

it("distinguishes a missing checkout from a missing login", async () => {
  githubReply();
  githubReply(1);
  const messages = await failedTunnel("--url", "https://example.org/");
  expect(messages).toContain("--repo OWNER/REPO");
  expect(messages).not.toContain("gh auth login");
});

it("keeps local URL paths intact for the preview policy", () => {
  expect(labTarget("http://localhost:5173/cart?a=1", "nvda", true)).toEqual({
    port: 5173,
    path: "/cart?a=1",
  });
  expect(labTarget("http://127.0.0.1:8080", "voiceover", false)).toEqual({ port: 8080, path: "/" });
  expect(labTarget("https://example.org/cart", "voiceover", false)).toEqual({
    url: "https://example.org/cart",
  });
  for (const value of [
    "http://localhost:5173/../checkout",
    "http://localhost:5173/#secret",
    "http://user@localhost:5173/",
    "http://localhost:65536/",
    "http://0.0.0.0:5173/",
    "http://127.0.0.1:5173/.env",
  ])
    expect(() => labTarget(value, "voiceover", false)).toThrow();
  expect(() => labTarget("https://example.org", "nvda", false)).toThrow();
  expect(() => labTarget("https://example.org", "voiceover", true)).toThrow();
});

function successfulLogin() {
  githubReply();
  githubReply(undefined, { id: 42, login: "developer", type: "User" });
  githubReply(undefined, {
    id: 43,
    owner: { id: 44 },
    full_name: "Demo/site",
    visibility: "public",
    default_branch: "main",
  });
}

it("identifies a missing NVDA workflow before asking to share a port", async () => {
  successfulLogin();
  githubReply(1, { status: "404" }, "gh: Not Found (HTTP 404)");
  const messages = await failedTunnel("--reader", "nvda", "--port", "5173", "--repo", "Demo/site");
  expect(messages).toContain("Demo/site");
  expect(messages).toContain(".github/workflows/accesslint-lab.yml");
  expect(messages).toContain("404");
  expect(messages).toContain("accesslint lab init");
  expect(messages).toContain("Keep drafts local until pinned");
  expect(messages).toContain("default branch");
  expect(messages).not.toContain("GET routes");
  expect(messages).not.toContain("foreground");
});

it("reports GitHub access failures before opening AccessLint sign-in", async () => {
  successfulLogin();
  githubReply(1, { status: "403" }, "gh: Forbidden (HTTP 403)");
  const messages = await failedTunnel("--url", "https://example.org/", "--repo", "Demo/site");
  expect(messages).toContain("Actions permissions");
  expect(messages).not.toContain("lab init");
  expect(messages).not.toContain("gh auth login");
});
