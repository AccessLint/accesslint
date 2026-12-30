import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { constants, mkdtempSync } from "node:fs";
import { access, realpath, rm, stat } from "node:fs/promises";
import net from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { Launcher } from "chrome-launcher";
import { listStates, readState, removeState, writeState, type ChromeState } from "./state.js";

/**
 * @accesslint/chrome — ensure a Chrome the CDP HTTP discovery API can drive.
 *
 * Two ideas carry the whole package:
 *
 * 1. Chrome must outlive the launcher. Our consumer is a one-shot `npx` call, so
 *    we spawn Chrome *detached* and record its pid/profile to a state file; a
 *    later `stop` reads that file to tear it down. (This is why we don't use
 *    chrome-launcher's `launch()` — it ties Chrome to the calling process. We
 *    use chrome-launcher only for cross-platform binary discovery.)
 *
 * 2. "Driveable" means HTTP discovery answers, never just TCP-open. A
 *    DevTools-checkbox / chrome-devtools-mcp Chrome holds the port but serves
 *    only a WebSocket, which `chrome-remote-interface` (and thus the CLI) can't
 *    use. So we probe `/json/version`, and if a port is TCP-busy but undriveable
 *    we step to the next free one.
 */

const HOST = "127.0.0.1"; // CDP debugging is local-only in practice
const DEFAULT_PORT = 9222;
const LAUNCH_READY_TIMEOUT_MS = process.platform === "win32" ? 20_000 : 12_000;
const execFileAsync = promisify(execFile);

export interface EnsureOptions {
  port?: number;
  headed?: boolean;
  /** When no system Chrome is found, download a managed Chrome for Testing instead of failing. */
  download?: boolean;
}

export interface EnsureResult {
  ok: true;
  /** "attached" = a driveable Chrome was already there; "launched" = we started one. */
  mode: "attached" | "launched";
  host: string;
  port: number;
  /** Browser version from /json/version, e.g. "Chrome/130.0...". */
  browser?: string;
  /** Present for launched instances — what `stop` acts on. */
  pid?: number;
  /** True when we own the instance's lifecycle (we launched it). */
  managed: boolean;
}

export interface StoppedInstance {
  port: number;
  pid: number;
}

export async function launchTemporary() {
  const browser = new Launcher({
    chromePath: await resolveChromePath(resolveDownload()),
    chromeFlags: ["--headless=new"],
    handleSIGINT: false,
  });
  try {
    await browser.launch();
    if (!browser.port || !browser.pid) throw new Error("Chrome did not start.");
    return { host: HOST, port: browser.port, close: () => browser.kill() };
  } catch (error) {
    browser.kill();
    throw error;
  }
}

interface DiscoveryInfo {
  Browser?: string;
}

export function resolvePort(opts: EnsureOptions = {}): number {
  if (opts.port !== undefined) return opts.port;
  const value = process.env.ACCESSLINT_CDP_PORT;
  if (value !== undefined) {
    if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535) {
      throw new Error("ACCESSLINT_CDP_PORT must be an integer from 1 to 65535");
    }
    return Number(value);
  }
  return DEFAULT_PORT;
}

export function resolveDownload(opts: EnsureOptions = {}): boolean {
  if (opts.download !== undefined) return opts.download;
  const env = process.env.ACCESSLINT_CHROME_DOWNLOAD;
  return env === "1" || env === "true";
}

/** The only signal that means "the CLI can drive this Chrome." */
async function discovery(port: number): Promise<DiscoveryInfo | null> {
  try {
    const res = await fetch(`http://${HOST}:${port}/json/version`, {
      signal: AbortSignal.timeout(1000),
    });
    return res.ok ? ((await res.json()) as DiscoveryInfo) : null;
  } catch {
    return null;
  }
}

/** Bare TCP liveness — tells "free port" apart from "occupied but undriveable." */
function tcpOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: HOST, port });
    const done = (r: boolean) => (socket.destroy(), resolve(r));
    socket.setTimeout(600);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

/** First bindable port at or after `preferred` (skips checkbox-mode squatters). */
async function freePort(preferred: number): Promise<number> {
  for (let port = preferred; port < preferred + 10; port++) {
    if (!(await tcpOpen(port))) return port;
  }
  throw new Error(
    `No free port in ${preferred}..${preferred + 9}. Free one or choose another debugging port.`,
  );
}

/** A Chrome we launched that still answers discovery; prunes dead records as it scans. */
async function managedAlive(): Promise<{ state: ChromeState; info: DiscoveryInfo } | null> {
  for (const state of listStates()) {
    const info = await discovery(state.port);
    if (info) return { state, info };
    removeState(state.port);
  }
  return null;
}

/**
 * Get-or-launch a driveable Chrome. Idempotent: attaches to one already serving
 * discovery on the requested port, or — when no port was pinned — to one we
 * already manage, rather than launching a second.
 *
 * When a port is pinned (explicit `port` or ACCESSLINT_CDP_PORT) and held by a
 * process that doesn't answer discovery, ensure fails rather than stepping to
 * another port: the caller asked for that exact port, so silently moving would
 * leave them pointed at the wrong one. Only an unpinned request steps past a
 * squatter to the next free port.
 */
export async function ensure(opts: EnsureOptions = {}): Promise<EnsureResult> {
  const port = resolvePort(opts);
  const pinned = opts.port !== undefined || process.env.ACCESSLINT_CDP_PORT !== undefined;
  const download = resolveDownload(opts);

  const existing = await discovery(port);
  if (existing)
    return {
      ok: true,
      mode: "attached",
      host: HOST,
      port,
      browser: existing.Browser,
      managed: false,
    };

  if (pinned) {
    if (await tcpOpen(port)) {
      throw new Error(
        `Port ${port} is held by a process that doesn't serve CDP discovery ` +
          `(likely a DevTools-checkbox or chrome-devtools-mcp Chrome). ` +
          `Free it or choose another debugging port.`,
      );
    }
    return launchOn(port, opts.headed, download);
  }

  const reuse = await managedAlive();
  if (reuse) {
    const { state, info } = reuse;
    return {
      ok: true,
      mode: "attached",
      host: HOST,
      port: state.port,
      browser: info.Browser,
      pid: state.pid,
      managed: true,
    };
  }

  return launchOn(await freePort(port), opts.headed, download);
}

async function launchOn(port: number, headed = false, download = false): Promise<EnsureResult> {
  const chromePath = await resolveChromePath(download);
  const userDataDir = mkdtempSync(join(tmpdir(), "accesslint-chrome-profile-"));
  const flags = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`, // required: Chrome won't expose port debugging on the default profile
    "--no-first-run",
    "--no-default-browser-check",
    "about:blank",
  ];
  if (!headed) flags.unshift("--headless=new");

  let child: ChildProcess | undefined;
  try {
    child = spawn(chromePath, flags, { detached: true, stdio: "ignore" });
    await once(child, "spawn");
    child.unref();
    const pid = child.pid;
    if (pid === undefined) throw new Error("Failed to spawn Chrome (no pid).");

    const info = await waitForDiscovery(port, child);
    writeState({ pid, port, userDataDir, startedAt: new Date().toISOString() });
    return {
      ok: true,
      mode: "launched",
      host: HOST,
      port,
      browser: info.Browser,
      pid,
      managed: true,
    };
  } catch (error) {
    const pid = child && !hasExited(child) ? child.pid : undefined;
    try {
      await cleanupChrome(pid, userDataDir);
    } catch (cleanupError) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`${message} Chrome profile cleanup failed: ${cleanupError}`, {
        cause: error,
      });
    }
    throw error;
  }
}

/** Tear down instances we launched (one port, or `all`), cleaning up profiles. */
export async function stop(
  opts: { port?: number; all?: boolean } = {},
): Promise<StoppedInstance[]> {
  const targets = opts.all
    ? listStates()
    : [readState(resolvePort(opts))].filter((s): s is ChromeState => s !== null);

  const stopped: StoppedInstance[] = [];
  for (const state of targets) {
    await cleanupChrome(state.pid, state.userDataDir);
    removeState(state.port);
    stopped.push({ port: state.port, pid: state.pid });
  }
  return stopped;
}

async function isExecutable(path: string): Promise<boolean> {
  try {
    if (!(await stat(path)).isFile()) return false;
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export async function resolveChromePath(download = false): Promise<string> {
  if (process.env.CHROME_PATH !== undefined) {
    const path = resolve(process.env.CHROME_PATH);
    if (await isExecutable(path)) return process.platform === "darwin" ? realpath(path) : path;
    throw new Error(
      "CHROME_PATH must point to an executable Chrome or Chromium file. Fix or unset CHROME_PATH.",
    );
  }

  // chrome-launcher honors CHROME_PATH and searches platform-specific locations.
  try {
    const found = Launcher.getFirstInstallation();
    if (found && (await isExecutable(found))) return found;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code !== "ERR_LAUNCHER_PATH_NOT_SET" && code !== "ERR_LAUNCHER_NOT_INSTALLED") throw error;
  }
  return (await managedChrome(download)).executablePath;
}

function chromeCacheDir(): string {
  return process.env.ACCESSLINT_CHROME_CACHE_DIR ?? join(homedir(), ".cache", "accesslint-chrome");
}

export function installChrome() {
  return managedChrome(true);
}

/** Locate or download a Chrome for Testing build, reusing the cache before any network call. */
async function managedChrome(download: boolean) {
  const browsers = await import("@puppeteer/browsers");
  const platform = browsers.detectBrowserPlatform();
  if (!platform)
    throw new Error(
      "Chrome for Testing is unavailable on this platform. Set CHROME_PATH to a local Chrome or Chromium executable.",
    );
  const cacheDir = chromeCacheDir();

  const cached = (await browsers.getInstalledBrowsers({ cacheDir }))
    .filter((b) => b.browser === browsers.Browser.CHROME && b.platform === platform)
    .sort((a, b) => b.buildId.localeCompare(a.buildId, "en", { numeric: true }));
  for (const { executablePath, buildId } of cached) {
    if (await isExecutable(executablePath)) return { executablePath, buildId, cached: true };
  }

  if (!download) {
    throw new Error(
      "No Chrome or Chromium found. Run accesslint browser install if your CLI supports it, or set CHROME_PATH to a local executable.",
    );
  }

  const buildId = await browsers.resolveBuildId(browsers.Browser.CHROME, platform, "stable");
  process.stderr.write(
    `@accesslint/chrome: downloading Chrome for Testing ${buildId} to ${cacheDir} (one time, ~170MB)...\n`,
  );
  const installed = await browsers.install({
    browser: browsers.Browser.CHROME,
    platform,
    buildId,
    cacheDir,
  });
  if (!(await isExecutable(installed.executablePath))) {
    throw new Error(
      `Chrome for Testing at ${installed.executablePath} is not executable. Check its permissions or set CHROME_PATH.`,
    );
  }
  process.stderr.write(`@accesslint/chrome: Chrome ready at ${installed.executablePath}\n`);
  return { executablePath: installed.executablePath, buildId, cached: false };
}

function hasExited(child: ChildProcess): boolean {
  return child.exitCode !== null || child.signalCode !== null;
}

async function waitForDiscovery(port: number, child: ChildProcess): Promise<DiscoveryInfo> {
  const start = Date.now();
  while (Date.now() - start < LAUNCH_READY_TIMEOUT_MS) {
    const info = await discovery(port);
    if (hasExited(child)) {
      const status = child.signalCode ?? `code ${child.exitCode}`;
      throw new Error(
        `Chrome (pid ${child.pid}) exited with ${status} after ${Date.now() - start}ms before discovery answered on ${HOST}:${port}.`,
      );
    }
    if (info) return info;
    await sleep(200);
  }
  throw new Error(
    `Chrome (pid ${child.pid}) did not answer discovery on ${HOST}:${port} within ${LAUNCH_READY_TIMEOUT_MS}ms.`,
  );
}

async function cleanupChrome(pid: number | undefined, userDataDir: string): Promise<void> {
  if (pid !== undefined) {
    await killTree(pid);
    // Let Chrome finish exiting before reclaiming the profile, or it races our
    // delete and rewrites lock/version files into a stale directory.
    await waitForExit(pid);
  }
  await rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

async function killTree(pid: number): Promise<void> {
  try {
    if (process.platform === "win32") {
      const taskkill = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
      await execFileAsync(taskkill, ["/PID", String(pid), "/T", "/F"], {
        windowsHide: true,
        timeout: 1500,
      });
    } else {
      // Detached children lead their own process group, so a negative pid signals
      // the whole group (Chrome + renderers). Fall back to the bare pid.
      process.kill(-pid);
    }
  } catch {
    try {
      process.kill(pid);
    } catch {
      /* already gone */
    }
  }
}

async function waitForExit(pid: number, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0); // existence check
    } catch {
      return; // gone
    }
    await sleep(50);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
