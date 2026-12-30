import {
  ensure,
  installChrome,
  launchTemporary,
  resolveChromePath,
  stop,
} from "@accesslint/chrome";
import { runCommand } from "citty";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { browserCommand, legacyBrowserCommands } from "./browser.js";
import { runLiveAudit } from "./cdp.js";
import { doctorCommand } from "./doctor.js";

vi.mock("@accesslint/chrome", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@accesslint/chrome")>()),
  ensure: vi.fn(),
  installChrome: vi.fn(),
  launchTemporary: vi.fn(),
  resolveChromePath: vi.fn(),
  stop: vi.fn(),
}));

const before = process.exitCode;
const audit = { url: "https://example.org/", coreOptions: {} };
const installation = { executablePath: "/tmp/chrome", buildId: "150.0.1.1", cached: false };

beforeEach(() => {
  vi.stubEnv("ACCESSLINT_CDP_PORT", undefined);
  vi.stubEnv("CHROME_PATH", undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("Not Chrome")),
  );
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(launchTemporary).mockRejectedValue(new Error("temporary browser requested"));
});

afterEach(() => {
  process.exitCode = before;
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("installs or reuses Chrome for Testing without launching it", async () => {
  vi.mocked(installChrome).mockResolvedValueOnce(installation);
  await runCommand(browserCommand, { rawArgs: ["install", "--format", "json"] });
  expect(JSON.parse(vi.mocked(console.log).mock.calls[0][0])).toEqual({
    ok: true,
    ...installation,
  });
  vi.mocked(installChrome).mockResolvedValueOnce({ ...installation, cached: true });
  await runCommand(browserCommand, { rawArgs: ["install"] });
  expect(console.log).toHaveBeenLastCalledWith(
    "Using cached Chrome for Testing 150.0.1.1 at /tmp/chrome",
  );
  expect(console.error).not.toHaveBeenCalled();
  expect(ensure).not.toHaveBeenCalled();
  expect(launchTemporary).not.toHaveBeenCalled();
});

it("keeps legacy endpoint JSON separate from deprecation warnings", async () => {
  const endpoint = {
    ok: true,
    host: "127.0.0.1",
    port: 9333,
    mode: "attached",
    managed: false,
  } as const;
  vi.mocked(ensure).mockResolvedValue(endpoint);
  vi.mocked(stop).mockResolvedValue([]);
  const rawArgs = ["--cdp-port", "9333"];
  await runCommand(legacyBrowserCommands.ensure, { rawArgs });
  expect(ensure).toHaveBeenCalledWith(expect.objectContaining({ port: 9333 }));
  expect(console.log).toHaveBeenLastCalledWith(JSON.stringify(endpoint));
  expect(console.error).toHaveBeenLastCalledWith(
    expect.stringContaining("Deprecated: accesslint browser ensure"),
  );
  await runCommand(legacyBrowserCommands.stop, { rawArgs });
  expect(console.log).toHaveBeenLastCalledWith(JSON.stringify({ ok: true, stopped: [] }));
  expect(console.error).toHaveBeenLastCalledWith(
    expect.stringContaining("Deprecated: accesslint browser stop"),
  );
});

it("launches directly without probing an existing debugging session", async () => {
  expect(await runLiveAudit(audit)).toMatchObject({
    error: expect.stringContaining("temporary browser requested"),
  });
  vi.stubEnv("ACCESSLINT_CDP_PORT", "9333");
  await runLiveAudit({ ...audit, isolated: true });
  expect(launchTemporary).toHaveBeenCalledTimes(2);
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  [{ attachExisting: true }, 9222],
  [{ host: "127.0.0.1" }, 9222],
  [{ port: 9333 }, 9333],
] as const)("requires the explicit debugging session for %j", async (options, port) => {
  expect(await runLiveAudit({ ...audit, ...options })).toMatchObject({
    ok: false,
    error: `CDP error: No Chrome debug session at 127.0.0.1:${port}`,
  });
  expect(fetch).toHaveBeenCalledWith(`http://127.0.0.1:${port}/json/list`, expect.anything());
  expect(launchTemporary).not.toHaveBeenCalled();
});

it("checks an explicit endpoint ahead of local executables and honors port precedence", async () => {
  vi.stubEnv("ACCESSLINT_CDP_PORT", "9444");
  vi.stubEnv("CHROME_PATH", "missing");
  expect(await runLiveAudit(audit)).toMatchObject({
    error: expect.stringContaining("127.0.0.1:9444"),
  });
  vi.mocked(fetch).mockResolvedValueOnce(Response.json([]));
  await runCommand(doctorCommand, { rawArgs: ["--cdp-port", "9333", "--format", "json"] });
  expect(JSON.parse(vi.mocked(console.log).mock.calls[0][0]).checks).toContainEqual({
    id: "chrome",
    status: "passed",
    message: expect.stringContaining("127.0.0.1:9333"),
  });
  expect(resolveChromePath).not.toHaveBeenCalled();
  expect(launchTemporary).not.toHaveBeenCalled();
});

it("reports an invalid CHROME_PATH without installing or launching Chrome", async () => {
  vi.stubEnv("CHROME_PATH", "missing");
  vi.mocked(resolveChromePath).mockRejectedValue(new Error("Fix or unset CHROME_PATH."));
  await runCommand(doctorCommand, { rawArgs: ["--format", "json"] });
  expect(JSON.parse(vi.mocked(console.log).mock.calls[0][0]).checks).toContainEqual({
    id: "chrome",
    status: "invalid",
    message: "Fix or unset CHROME_PATH.",
  });
  expect(resolveChromePath).toHaveBeenCalledWith(false);
  expect(launchTemporary).not.toHaveBeenCalled();
  expect(installChrome).not.toHaveBeenCalled();
});
