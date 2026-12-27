import { clearAllCaches, getAccessibleName } from "@accesslint/core";
import { observationSelector, sampleFocus } from "./focus";
import type { ControlState, ObservationAudit, ObservationSnapshot } from "./types";

const attributes = ["expanded", "pressed", "invalid", "checked", "selected", "busy"] as const;
const candidates = [
  "details",
  "dialog",
  "input[type=checkbox]",
  "input[type=radio]",
  "[role=alert]",
  "[role=status]",
  "[aria-live]",
  ...attributes.map((key) => "[aria-" + key + "]"),
].join(",");

export function captureSnapshot(doc: Document, audit: ObservationAudit, preferTestIds: boolean) {
  const states: ObservationSnapshot["states"] = Object.create(null);
  const open: string[] = [];
  for (const node of doc.querySelectorAll<HTMLElement>(candidates)) {
    if (node.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false)
      continue;
    const state: ControlState = {};
    for (const key of attributes) {
      const value = node.getAttribute("aria-" + key);
      if (value !== null) state[key] = value;
    }
    if (node.matches("details,dialog")) state.open = node.hasAttribute("open");
    if (node.matches("input[type=checkbox],input[type=radio]"))
      state.checked = (node as HTMLInputElement).checked;
    if (node.matches("[role=alert],[role=status],[aria-live]:not([aria-live=off])"))
      state.message = (node.innerText ?? node.textContent ?? "").trim().slice(0, 120);
    const selector = observationSelector(node, preferTestIds);
    if (state.open || state.expanded === "true")
      open.push(getAccessibleName(node.querySelector("summary") ?? node).slice(0, 120) || selector);
    states[selector] = state;
  }
  const snapshot: ObservationSnapshot = {
    states,
    violations: audit.violations.map(({ ruleId, selector, impact, message, element }) => ({
      ruleId,
      impact,
      message: message.slice(0, 160),
      selector:
        preferTestIds && element?.ownerDocument === doc
          ? observationSelector(element, true)
          : selector,
    })),
    skippedRules: audit.skippedRules.map(({ ruleId, error }) => ({ ruleId, error })),
  };
  return { snapshot, open };
}

export function samplePage(doc: Document, preferTestIds: boolean) {
  const view = doc.defaultView;
  clearAllCaches();
  return {
    focus: sampleFocus(doc, preferTestIds),
    scroll: [view?.scrollX ?? 0, view?.scrollY ?? 0] as [number, number],
    overflowX: view ? Math.max(0, doc.documentElement.scrollWidth - view.innerWidth) : 0,
  };
}

export async function waitForQuiet(
  doc: Document,
  preferTestIds: boolean,
  quietMs: number,
  timeoutMs: number,
  signal: AbortSignal,
) {
  const view = doc.defaultView;
  if (!view) throw new Error("Observation requires a document with a window");
  const start = performance.now();
  let changedAt = start;
  let last = JSON.stringify(samplePage(doc, preferTestIds));
  const mutations = new view.MutationObserver(() => {
    changedAt = performance.now();
  });
  let frame = 0;
  let timer = 0;
  let cancel: () => void;
  try {
    return await new Promise<boolean>((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener("abort", cancel, { once: true });
      mutations.observe(doc, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
      timer = view.setTimeout(() => resolve(false), timeoutMs);
      function tick() {
        try {
          const current = JSON.stringify(samplePage(doc, preferTestIds));
          const now = performance.now();
          if (current !== last) changedAt = now;
          last = current;
          if (now - start >= timeoutMs) resolve(false);
          else if (now - changedAt >= quietMs) resolve(true);
          else frame = view!.requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      }
      frame = view.requestAnimationFrame(tick);
    });
  } finally {
    mutations.disconnect();
    view.clearTimeout(timer);
    view.cancelAnimationFrame(frame);
    signal.removeEventListener("abort", cancel!);
  }
}
