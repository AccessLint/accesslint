import { runAudit, clearAllCaches } from "@accesslint/core";
import { captureSnapshot, samplePage, waitForQuiet } from "./capture";
import { previewFocus } from "./focus";
import { auditSummary, controlChanges } from "./report";
import type {
  AccessibilityObserver,
  Observation,
  ObservationAudit,
  ObservationId,
  ObservationSnapshot,
  ObserverOptions,
  SettledObservation,
} from "./types";

export type * from "./types";
export type { FocusObservation, FocusPreview } from "./focus";

export function createObserver(
  doc: Document,
  options: ObserverOptions = {},
): AccessibilityObserver {
  const {
    quietMs = 50,
    timeoutMs = 900,
    preferTestIds = false,
    includeSnapshot = false,
    onReport,
  } = options;
  if (!Number.isFinite(quietMs) || quietMs < 0)
    throw new RangeError("quietMs must be finite and nonnegative");
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647)
    throw new RangeError("timeoutMs must be a positive timer duration");
  const auditOptions = { ...options.audit, disabledRules: options.audit?.disabledRules?.slice() };
  const controller = new AbortController();
  const { signal } = controller;
  let busy = false;
  let previous:
    | { id: ObservationId; root: WeakRef<Element>; snapshot: ObservationSnapshot }
    | undefined;

  function checkOpen() {
    if (signal.aborted) throw new Error("Observer is closed");
  }

  function complete(
    id: ObservationId,
    start: number,
    supplied?: ObservationAudit,
  ): SettledObservation {
    const before = performance.now();
    const audit = supplied ?? runAudit(doc, auditOptions);
    const scan = supplied ? 0 : performance.now() - before;
    const sample = samplePage(doc, preferTestIds);
    const { snapshot, open } = captureSnapshot(doc, audit, preferTestIds);
    const prior = previous?.root.deref() === doc.documentElement ? previous : undefined;
    const report: SettledObservation = {
      id,
      settled: true,
      source: supplied ? "provided" : "scan",
      path: doc.location?.pathname ?? "",
      ...sample,
      open,
      baseline: !prior,
      comparedTo: prior?.id ?? null,
      ...(prior ? controlChanges(prior.snapshot, snapshot) : {}),
      audit: auditSummary(prior?.snapshot, snapshot),
      ...(includeSnapshot ? { snapshot: structuredClone(snapshot) } : {}),
      ms: { scan, observe: performance.now() - start },
    };
    previous = { id, root: new WeakRef(doc.documentElement), snapshot };
    return report;
  }

  async function publish<T extends Observation>(
    id: ObservationId,
    capture: (start: number) => T | Promise<T>,
  ): Promise<T> {
    checkOpen();
    if (busy) throw new Error("Await the previous observation before starting another");
    if (typeof id !== "string" && !Number.isFinite(id))
      throw new TypeError("Expected a string or finite numeric observation ID");
    busy = true;
    const before = previous;
    try {
      const report = await capture(performance.now());
      signal.throwIfAborted();
      await onReport?.(report);
      return report;
    } catch (error) {
      if (!signal.aborted) previous = before;
      throw error;
    } finally {
      busy = false;
    }
  }

  return {
    preview() {
      checkOpen();
      clearAllCaches();
      return previewFocus(doc, preferTestIds);
    },
    observe(id) {
      return publish<Observation>(id, async (start) => {
        const settled = await waitForQuiet(doc, preferTestIds, quietMs, timeoutMs, signal);
        signal.throwIfAborted();
        if (settled) return complete(id, start);
        return {
          id,
          settled: false,
          path: doc.location?.pathname ?? "",
          ...samplePage(doc, preferTestIds),
          audit: { pending: true },
          ms: { scan: 0, observe: performance.now() - start },
        };
      });
    },
    record(id, audit) {
      return publish(id, (start) => {
        if (!audit || !Array.isArray(audit.violations) || !Array.isArray(audit.skippedRules))
          throw new TypeError("record requires violations and skippedRules from a completed audit");
        return complete(id, start, audit);
      });
    },
    close() {
      controller.abort();
      previous = undefined;
    },
  };
}
