import type { Rule } from "../types";
import { checkElements, resumable } from "../define-rule";
import { isHiddenForAria } from "../utils/aria";
import { isTabStop } from "../utils/tab-order";
import { isHiddenFrame } from "./frame-helpers";

// Natively focusable elements that aren't themselves excluded from tab order.
// The :not([tabindex="-1"]) guards cover ACT inapplicable cases where every
// interactive element inside the frame has been individually excluded.
const FOCUSABLE_IN_FRAME = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "audio[controls]",
  "video[controls]",
  '[contenteditable]:not([contenteditable="false"])',
  "details > summary:first-of-type",
  "area[href]",
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(", ");

// Use contentDocument when available (same-origin src= iframes in real browsers).
// For srcdoc iframes the browser loads content asynchronously, so contentDocument
// may be empty at rule-run time; fall back to DOMParser on the raw attribute.
function getFrameDocument(frame: HTMLIFrameElement): Document | null {
  const frameDoc = frame.contentDocument;
  const srcdoc = frame.getAttribute("srcdoc");
  if (!srcdoc || frameDoc?.body?.innerHTML.trim()) return frameDoc;
  try {
    return new DOMParser().parseFromString(srcdoc, "text/html");
  } catch {
    return null;
  }
}

function hasTabStop(frame: HTMLIFrameElement): boolean {
  const doc = getFrameDocument(frame);
  if (!doc) return false;
  for (const candidate of doc.querySelectorAll<HTMLElement>(FOCUSABLE_IN_FRAME)) {
    if (isTabStop(candidate)) return true;
  }
  return false;
}

export const frameFocusableContent: Rule = {
  id: "labels-and-names/frame-focusable-content",
  category: "labels-and-names",
  actRuleIds: ["akn7bn"],
  wcag: ["2.1.1"],
  level: "A",
  fixability: "mechanical",
  description: "Iframes with interactive content must not be excluded from the tab order.",
  guidance:
    'An <iframe> with tabindex="-1" removes the frame itself from the tab order, but focusable elements inside remain reachable with arrow keys on some browsers and are unreachable on others. Remove tabindex="-1" from the iframe, or add tabindex="-1" to every focusable element inside it. If the frame is decorative, add aria-hidden="true" instead.',
  applicable: (doc) => doc.querySelector('iframe[tabindex="-1"]') !== null,
  run: resumable(function* (doc, shouldPause, options) {
    // When a modal dialog is open, the browser's focus trap renders everything
    // outside the dialog unreachable. The iframe's tabindex="-1" is irrelevant
    // in that context — the frame is already inaccessible.
    const hasOpenDialog = doc.querySelector("dialog[open]") !== null;
    return yield* checkElements(doc, frameFocusableContent.id, shouldPause, options, {
      selector: "iframe",
      skipAriaHidden: false,
      check(frame) {
        if (!frame.hasAttribute("tabindex") || frame.tabIndex >= 0) return;
        if (isHiddenFrame(frame) || isHiddenForAria(frame)) return;
        if (hasOpenDialog && !frame.closest("dialog[open]")) return;

        // Check for focusable content not itself removed from tab order
        if (!hasTabStop(frame)) return;

        return {
          impact: "serious",
          message:
            'iframe has tabindex="-1" but contains focusable content, making it unreachable by keyboard.',
          fix: { type: "remove-attribute", attribute: "tabindex" },
        };
      },
    });
  }),
};
