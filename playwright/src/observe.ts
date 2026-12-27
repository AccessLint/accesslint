import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type {
  AccessibilityObserver,
  FocusPreview,
  Observation,
  ObservationId,
  ObserverOptions,
} from "@accesslint/core/observe";

export type {
  FocusObservation,
  FocusPreview,
  Observation,
  ObservationId,
  ObservationSnapshot,
  PendingObservation,
  SettledObservation,
} from "@accesslint/core/observe";

export type ObservationEvent =
  | { type: "preview"; id: ObservationId; pending: true; focus: FocusPreview | null }
  | { type: "report"; id: ObservationId; report: Observation };

export interface PageObserverOptions extends Omit<ObserverOptions, "onReport"> {
  onEvent?: (event: ObservationEvent) => void | Promise<void>;
}

export interface PageObserver {
  initial: Observation;
  act(id: ObservationId, perform?: () => unknown): Promise<Observation>;
  close(): Promise<void>;
}

interface Runtime {
  create: typeof import("@accesslint/core/observe").createObserver;
  observer: AccessibilityObserver;
}

interface ObserverHandle {
  evaluate<T, Arg>(fn: (runtime: Runtime, arg: Arg) => Promise<T>, arg: Arg): Promise<T>;
  dispose(): Promise<void>;
}

export interface ObservationPage {
  evaluateHandle(script: string): Promise<ObserverHandle>;
  waitForLoadState(state: "domcontentloaded", options: { timeout: number }): Promise<void>;
  isClosed(): boolean;
}

const require = createRequire(import.meta.url);
let script: string | undefined;

async function install(page: ObservationPage, options: ObserverOptions) {
  if (!script) {
    const bundle = await readFile(require.resolve("@accesslint/core/observe/iife"), "utf8");
    script = `(() => { ${bundle}
      return { create: AccessLintObserver.createObserver };
    })()`;
  }
  const handle = await page.evaluateHandle(script);
  try {
    await handle.evaluate(async (runtime, settings) => {
      runtime.observer = runtime.create(document, settings);
    }, options);
    return handle;
  } catch (error) {
    await handle.dispose();
    throw error;
  }
}

export async function observePage(
  page: ObservationPage,
  options: PageObserverOptions = {},
): Promise<PageObserver> {
  const { onEvent, ...settings } = options;
  if (settings.audit) settings.audit = structuredClone(settings.audit);
  let handle: ObserverHandle | undefined;
  let busy = false;
  let closed = false;

  async function release() {
    const current = handle;
    handle = undefined;
    if (current) await current.dispose();
  }

  async function read<T>(capture: (handle: ObserverHandle) => Promise<T>): Promise<T> {
    async function attempt() {
      handle ??= await install(page, settings);
      return capture(handle);
    }
    try {
      return await attempt();
    } catch (error) {
      if (
        page.isClosed() ||
        !(error instanceof Error) ||
        !/execution context was destroyed|cannot find context|cannot find object|JSHandle is disposed|context they were created/i.test(
          error.message,
        )
      )
        throw error;
      await release();
      await page.waitForLoadState("domcontentloaded", { timeout: settings.timeoutMs ?? 900 });
      return attempt();
    }
  }

  async function capture(id: ObservationId) {
    return read((runtime) =>
      runtime.evaluate((session, actionId) => session.observer.observe(actionId), id),
    );
  }

  async function deliver(report: Observation) {
    try {
      await onEvent?.({ type: "report", id: report.id, report });
      return report;
    } catch (error) {
      await release();
      throw error;
    }
  }

  async function act(id: ObservationId, perform?: () => unknown): Promise<Observation> {
    if (closed || page.isClosed()) throw new Error("Observer or page is closed");
    if (busy) throw new Error("Await the previous action before starting another");
    if (typeof id !== "string" && !Number.isFinite(id))
      throw new TypeError("Expected a string or finite numeric observation ID");
    busy = true;
    try {
      await perform?.();
      if (onEvent) {
        const focus = await read((runtime) =>
          runtime.evaluate(async (session) => session.observer.preview(), undefined),
        );
        const [observation, delivery] = await Promise.allSettled([
          capture(id),
          Promise.resolve().then(() => onEvent({ type: "preview", id, pending: true, focus })),
        ]);
        if (delivery.status === "rejected") {
          await release();
          throw delivery.reason;
        }
        if (observation.status === "rejected") throw observation.reason;
        return await deliver(observation.value);
      }
      return await capture(id);
    } finally {
      busy = false;
    }
  }

  async function close() {
    if (busy) throw new Error("Await the current action before closing the observer");
    closed = true;
    await release();
  }

  try {
    return { initial: await deliver(await capture(0)), act, close };
  } catch (error) {
    await close();
    throw error;
  }
}
