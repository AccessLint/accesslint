import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Browser, BrowserPlatform, computeExecutablePath } from "@puppeteer/browsers";
import { Launcher } from "chrome-launcher";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installChrome, resolveChromePath } from "./chrome.js";

const { install, resolveBuildId } = vi.hoisted(() => ({
  install: vi.fn(),
  resolveBuildId: vi.fn(),
}));

vi.mock("@puppeteer/browsers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@puppeteer/browsers")>()),
  detectBrowserPlatform: () => BrowserPlatform.LINUX,
  install,
  resolveBuildId,
}));

let cacheDir: string;
const platform = BrowserPlatform.LINUX;
const browser = Browser.CHROME;
const buildId = "147.0.10.0";

function executable(version: string, target = platform) {
  const path = computeExecutablePath({ browser, buildId: version, cacheDir, platform: target });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, "", { mode: 0o700 });
  return path;
}

beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), "accesslint-chrome-install-"));
  vi.stubEnv("ACCESSLINT_CHROME_CACHE_DIR", cacheDir);
  vi.stubEnv("CHROME_PATH", undefined);
  vi.spyOn(Launcher, "getFirstInstallation").mockImplementation(() => {
    throw Object.assign(new Error("No Chrome"), { code: "ERR_LAUNCHER_PATH_NOT_SET" });
  });
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  resolveBuildId.mockResolvedValue(buildId);
  install.mockImplementation(async () => ({ executablePath: executable(buildId) }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  rmSync(cacheDir, { recursive: true, force: true });
});

it("prefers the explicitly configured executable, then system Chrome, over a cached build", async () => {
  const system = executable("144");
  vi.mocked(Launcher.getFirstInstallation).mockReturnValue(system);
  executable(buildId);
  vi.stubEnv("CHROME_PATH", process.execPath);
  await expect(resolveChromePath(false)).resolves.toBe(process.execPath);
  expect(Launcher.getFirstInstallation).not.toHaveBeenCalled();
  vi.stubEnv("CHROME_PATH", undefined);
  await expect(resolveChromePath(true)).resolves.toBe(system);
  expect(resolveBuildId).not.toHaveBeenCalled();
});

it.runIf(process.platform === "darwin")(
  "resolves macOS executable links inside the original app bundle",
  async () => {
    const target = executable(buildId);
    const link = join(cacheDir, "external-link");
    symlinkSync(target, link);
    vi.stubEnv("CHROME_PATH", link);
    await expect(resolveChromePath()).resolves.toBe(realpathSync(target));
  },
);

it("rejects a bad CHROME_PATH without silently selecting or installing another browser", async () => {
  executable(buildId);
  for (const path of [cacheDir, join(cacheDir, "missing")]) {
    vi.stubEnv("CHROME_PATH", path);
    await expect(resolveChromePath(true)).rejects.toThrow(/CHROME_PATH/);
  }
  expect(Launcher.getFirstInstallation).not.toHaveBeenCalled();
  expect(install).not.toHaveBeenCalled();
});

it("reuses the latest usable platform build when Linux discovery finds no Chrome", async () => {
  executable("147.0.9.0");
  const path = executable(buildId);
  executable("160", BrowserPlatform.MAC_ARM);
  rmSync(executable("159"));
  if (process.platform !== "win32") chmodSync(executable("157"), 0o600);
  await expect(resolveChromePath(false)).resolves.toBe(path);
  await expect(installChrome()).resolves.toEqual({ buildId, executablePath: path, cached: true });
  expect(resolveBuildId).not.toHaveBeenCalled();
  expect(install).not.toHaveBeenCalled();
});

it("reports a missing browser without making network calls or suggesting a scan flag", async () => {
  vi.mocked(Launcher.getFirstInstallation).mockReturnValue(undefined);
  await expect(resolveChromePath(false)).rejects.toThrow(/accesslint browser install.*CHROME_PATH/);
  expect(resolveBuildId).not.toHaveBeenCalled();
  expect(install).not.toHaveBeenCalled();
});

it("installs once on explicit request even with system Chrome and reuses the result offline", async () => {
  vi.mocked(Launcher.getFirstInstallation).mockReturnValueOnce(process.execPath);
  const first = await installChrome();
  expect(first).toMatchObject({ buildId, cached: false });
  expect(Launcher.getFirstInstallation).not.toHaveBeenCalled();
  expect(resolveBuildId).toHaveBeenCalledWith(browser, platform, "stable");
  expect(install).toHaveBeenCalledWith({ browser, platform, buildId, cacheDir });
  expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining("downloading"));
  await expect(installChrome()).resolves.toEqual({ ...first, cached: true });
  expect(install).toHaveBeenCalledTimes(1);
  expect(resolveBuildId).toHaveBeenCalledTimes(1);
});

it("still accepts explicit download opt-in during resolution and checks the installed file", async () => {
  install.mockResolvedValueOnce({ executablePath: join(cacheDir, "missing") });
  await expect(resolveChromePath(true)).rejects.toThrow(/not executable/);
  await expect(resolveChromePath(true)).resolves.toBeDefined();
  expect(install).toHaveBeenCalledTimes(2);
});
