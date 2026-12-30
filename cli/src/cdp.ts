import { lookup } from "node:dns/promises";
import CDP from "chrome-remote-interface";
import { launchTemporary, resolvePort } from "@accesslint/chrome";
import type { AuditResult, Violation } from "@accesslint/core";
import type { SnapshotViolation } from "@accesslint/matchers-internal/snapshot";
import { loadCoreIIFE } from "./iife-source.js";
import {
  buildAuditExpression,
  mapInPageToSnapshot,
  type InPageOk,
  type InPageErr,
} from "./cdp-audit.js";

const DEFAULT_HOST = "127.0.0.1";
const NAVIGATION_TIMEOUT_MS = 15_000;
const WAIT_FOR_DEFAULT_MS = 10_000;
const WAIT_POLL_INTERVAL_MS = 100;

export interface RunLiveAuditOptions {
  /** Audit a URL by navigating Chrome to it. Provide exactly one of `url` / `html`. */
  url?: string;
  /** Audit an HTML string by loading it into a blank tab via Page.setDocumentContent. */
  html?: string;
  host?: string;
  port?: number;
  attachExisting?: boolean;
  isolated?: boolean;
  signal?: AbortSignal;
  waitFor?: string;
  waitTimeoutMs?: number;
  selector?: string;
  coreOptions: {
    disabledRules?: string[];
    includeAAA?: boolean;
    componentMode?: boolean;
  };
}

export type RunLiveAuditOutcome =
  | { ok: true; result: AuditResult; snapshotViolations: SnapshotViolation[] }
  | { ok: false; error: string };

interface TargetInfo {
  id: string;
  type: string;
  url: string;
}

async function listTargets(host: string, port: number): Promise<TargetInfo[]> {
  const { address, family } = await lookup(host);
  const ip = family === 6 ? `[${address}]` : address;
  const response = await fetch(`http://${ip}:${port}/json/list`, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Chrome debugging endpoint unavailable");
  const targets = await response.json();
  if (!Array.isArray(targets)) throw new Error("Invalid Chrome debugging response");
  return targets;
}

function summarizeException(detail: {
  text?: string;
  exception?: { description?: string };
}): string {
  if (detail.exception?.description) return detail.exception.description.split("\n")[0]!;
  return detail.text ?? "Unknown in-page exception";
}

async function navigate(
  client: CDP.Client,
  url: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<void> {
  const statuses = new Map<string, number>();
  await client.Network.enable();
  client.Network.responseReceived(({ type, loaderId, response }) => {
    if (type === "Document") statuses.set(loaderId, response.status);
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let interrupt: () => void;
  const timeout = new Promise<never>((_, reject) => {
    interrupt = () => reject(signal?.reason);
    signal?.addEventListener("abort", interrupt);
    timer = setTimeout(
      () => reject(new Error(`Timed out after ${timeoutMs}ms waiting for page load`)),
      timeoutMs,
    );
  });
  try {
    const loaded = client.Page.loadEventFired();
    const page = await Promise.race([client.Page.navigate({ url }), timeout]);
    if (page.errorText) throw new Error(page.errorText);
    await Promise.race([loaded, timeout]);
    const status = page.loaderId && statuses.get(page.loaderId);
    if (!status || status < 200 || status >= 300) {
      throw new Error(status ? `Page returned HTTP ${status}` : "No document response");
    }
  } finally {
    signal?.removeEventListener("abort", interrupt!);
    if (timer) clearTimeout(timer);
  }
}

async function waitForSelector(
  client: CDP.Client,
  selector: string,
  timeoutMs: number,
): Promise<void> {
  const probe = `Boolean(document.querySelector(${JSON.stringify(selector)}))`;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await client.Runtime.evaluate({ expression: probe, returnByValue: true });
    if (res.exceptionDetails)
      throw new Error(`selector probe failed: ${summarizeException(res.exceptionDetails)}`);
    if (res.result.value === true) return;
    await new Promise((r) => setTimeout(r, WAIT_POLL_INTERVAL_MS));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for selector "${selector}"`);
}

async function waitForExpression(
  client: CDP.Client,
  waitFor: string,
  timeoutMs: number,
): Promise<void> {
  const probe = `(() => {
    const value = ${JSON.stringify(waitFor)};
    try {
      if (document.querySelector(value)) return true;
    } catch (error) {
      if (error.name !== "SyntaxError") throw error;
    }
    return document.body?.innerText.includes(value) ?? false;
  })()`;

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await client.Runtime.evaluate({ expression: probe, returnByValue: true });
    if (res.exceptionDetails)
      throw new Error(`waitFor probe failed: ${summarizeException(res.exceptionDetails)}`);
    if (res.result.value === true) return;
    await new Promise((r) => setTimeout(r, WAIT_POLL_INTERVAL_MS));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for "${waitFor}"`);
}

type Session = { host: string; port: number; targets?: TargetInfo[]; close?: () => void };

export async function requestedSession(
  opts: Pick<RunLiveAuditOptions, "host" | "port" | "attachExisting" | "isolated">,
) {
  if (
    opts.isolated ||
    (!opts.attachExisting &&
      !opts.host &&
      opts.port === undefined &&
      process.env.ACCESSLINT_CDP_PORT === undefined)
  )
    return;
  const host = opts.host ?? DEFAULT_HOST;
  const port = resolvePort({ port: opts.port });
  try {
    return { host, port, targets: await listTargets(host, port) };
  } catch {
    throw new Error(`No Chrome debug session at ${host}:${port}`);
  }
}

// Attach to a reachable CDP session; if none answers, launch one via @accesslint/chrome.
async function connectOrLaunch(opts: RunLiveAuditOptions): Promise<Session> {
  return (await requestedSession(opts)) ?? launchTemporary();
}

export async function runLiveAudit(opts: RunLiveAuditOptions): Promise<RunLiveAuditOutcome> {
  const contentMode = opts.html != null;
  let session: Session | undefined;
  let createdTargetId: string | undefined;
  let client: CDP.Client | undefined;
  const interrupt = () => void client?.close().catch(() => {});
  try {
    if (opts.attachExisting && !opts.url) throw new Error("--attach requires a URL");
    opts.signal?.throwIfAborted();
    session = await connectOrLaunch(opts);
    opts.signal?.throwIfAborted();
    const { host, port } = session;
    let target: TargetInfo;
    if (opts.attachExisting) {
      const url = new URL(opts.url!).href;
      const matches = session.targets?.filter((t) => t.type === "page" && t.url === url);
      if (!matches || matches.length !== 1) {
        throw new Error(`--attach requires exactly one tab matching "${url}"`);
      }
      target = matches[0];
    } else {
      target = (await CDP.New({ host, port })) as TargetInfo;
      createdTargetId = target.id;
    }
    client = await CDP({ host, port, target: target.id });
    opts.signal?.throwIfAborted();
    opts.signal?.addEventListener("abort", interrupt);
    await client.Page.enable();
    await client.Runtime.enable();

    if (contentMode) {
      const { frameTree } = await client.Page.getFrameTree();
      await client.Page.setDocumentContent({ frameId: frameTree.frame.id, html: opts.html! });
    } else if (createdTargetId) {
      await navigate(client, opts.url!, NAVIGATION_TIMEOUT_MS, opts.signal);
    }

    if (opts.waitFor) {
      const wait = opts.isolated ? waitForSelector : waitForExpression;
      await wait(client, opts.waitFor, opts.waitTimeoutMs ?? WAIT_FOR_DEFAULT_MS);
    }

    if (opts.selector) {
      await waitForSelector(client, opts.selector, opts.waitTimeoutMs ?? WAIT_FOR_DEFAULT_MS);
    }

    const { bytes, version } = loadCoreIIFE();
    const expression = buildAuditExpression(
      bytes,
      opts.coreOptions,
      opts.selector,
      version,
      opts.isolated ? opts.waitFor : undefined,
    );

    const evalResult = await client.Runtime.evaluate({
      expression,
      awaitPromise: true,
      returnByValue: true,
      timeout: 30_000,
    });

    if (evalResult.exceptionDetails) {
      return {
        ok: false,
        error: `In-page audit failed: ${summarizeException(evalResult.exceptionDetails)}`,
      };
    }

    const raw = evalResult.result.value;
    if (typeof raw !== "string") {
      return { ok: false, error: `Expected JSON string from in-page audit, got ${typeof raw}` };
    }

    let parsed: InPageOk | InPageErr;
    try {
      parsed = JSON.parse(raw) as InPageOk | InPageErr;
    } catch (err) {
      return {
        ok: false,
        error: `Could not parse in-page audit result: ${err instanceof Error ? err.message : String(err)}`,
      };
    }

    if (!parsed.ok) {
      return { ok: false, error: `In-page audit threw: ${parsed.error}` };
    }

    if ((opts.attachExisting || opts.isolated) && parsed.url !== new URL(opts.url!).href) {
      throw new Error(`Expected "${opts.url}" but observed "${parsed.url}"`);
    }
    const snapshotViolations: SnapshotViolation[] = mapInPageToSnapshot(parsed.violations);

    return {
      ok: true,
      result: {
        url: parsed.url,
        timestamp: parsed.timestamp,
        testEngine: parsed.testEngine,
        testEnvironment: parsed.testEnvironment,
        ruleCount: parsed.ruleCount,
        skippedRules: parsed.skippedRules,
        violations: parsed.violations as unknown as Violation[],
      },
      snapshotViolations,
    };
  } catch (err) {
    return { ok: false, error: `CDP error: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    opts.signal?.removeEventListener("abort", interrupt);
    try {
      await client?.close();
    } catch {
      /* best-effort */
    }
    if (createdTargetId && session) {
      const { host, port } = session;
      try {
        await CDP.Close({ host, port, id: createdTargetId });
        if (!session.close) {
          for (let i = 0; i < 20; i++) {
            if (!(await listTargets(host, port)).some((t) => t.id === createdTargetId)) break;
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
        }
      } catch {
        /* best-effort */
      }
    }
    session?.close?.();
  }
}
