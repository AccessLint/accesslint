import type { asyncProtocol } from "./web-bench/performance.js";

declare const axe: typeof import("axe-core");
declare const AccessLintCore: {
  runAuditAsync(
    document: Document,
    options: { budgetMs: number; signal: AbortSignal },
  ): Promise<unknown>;
};

export interface AuditTiming {
  elapsedMs: number;
  blockingMs: number;
  longestTaskMs: number;
  eventLoopDelayMs: number;
}

export async function measureAudit(
  engine: "axe" | "accesslint",
  { budgetMs, probeIntervalMs }: typeof asyncProtocol,
  timeoutMs: number,
  evidence = false,
) {
  if (!PerformanceObserver.supportedEntryTypes.includes("longtask")) {
    throw new Error("Long task reporting unavailable");
  }
  const tasks: PerformanceEntry[] = [];
  const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries()));
  const controller = new AbortController();
  const resultTypes: ("violations" | "incomplete")[] = evidence
    ? ["violations", "incomplete"]
    : ["violations"];
  await new Promise((resolve) => setTimeout(resolve, 0));
  observer.observe({ type: "longtask" });
  let timer: number | undefined;
  let eventLoopDelayMs = 0;
  const probe = window.setInterval(() => {
    const now = performance.now();
    eventLoopDelayMs = Math.max(eventLoopDelayMs, now - lastTick - probeIntervalMs);
    lastTick = now;
  }, probeIntervalMs);
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      const error = new Error("audit timeout");
      reject(error);
      controller.abort(error);
    }, timeoutMs);
  });
  const start = performance.now();
  let lastTick = start;
  try {
    const audit =
      engine === "axe"
        ? axe.run(document, { resultTypes, elementRef: true, iframes: false })
        : AccessLintCore.runAuditAsync(document, { budgetMs, signal: controller.signal });
    const result = await Promise.race([audit, deadline]);
    const end = performance.now();
    const elapsedMs = end - start;
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) throw new Error("invalid audit duration");
    if (elapsedMs > timeoutMs) throw new Error("audit timeout");
    eventLoopDelayMs = Math.max(eventLoopDelayMs, end - lastTick - probeIntervalMs);
    window.clearInterval(probe);
    window.clearTimeout(timer);
    await new Promise((resolve) => setTimeout(resolve, 0));
    tasks.push(...observer.takeRecords());
    let blockingMs = 0;
    let longestTaskMs = 0;
    for (const task of tasks) {
      const overlap =
        Math.min(end, task.startTime + task.duration) - Math.max(start, task.startTime);
      if (overlap >= 50) {
        longestTaskMs = Math.max(longestTaskMs, overlap);
        blockingMs += overlap - 50;
      }
    }
    return { result, timing: { elapsedMs, blockingMs, longestTaskMs, eventLoopDelayMs } };
  } finally {
    window.clearInterval(probe);
    window.clearTimeout(timer);
    observer.disconnect();
  }
}
