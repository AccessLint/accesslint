import type { Rule } from "../types";
import { createViolation } from "../define-rule";
import { getHtmlSnippet } from "../utils/selector";
import { FOCUSABLE_SELECTOR } from "../utils/aria";
import { isTabStop } from "../utils/tab-order";

/**
 * Detect focus sentinel pattern: an off-screen element whose focus is
 * redirected via a script (e.g. `getElementById('id').addEventListener('focus', ...)`
 * that calls `.focus()` on another element). We check both positioning and
 * script content because off-screen alone doesn't indicate a sentinel.
 */
function isFocusSentinel(el: HTMLElement): boolean {
  // Must be off-screen
  const view = el.ownerDocument.defaultView;
  if (!view) return false;
  const style = view.getComputedStyle(el);
  const position = style.position;
  if (position !== "absolute" && position !== "fixed") return false;
  const top = parseFloat(style.top);
  const left = parseFloat(style.left);
  const offScreen = top < -500 || left < -500;
  if (!offScreen) return false;

  // Must have a focus redirect: check scripts for addEventListener('focus',...)
  // on this element that calls .focus()
  const id = el.id;
  if (!id) return false;
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `getElementById\\s*\\(\\s*['"]${escapedId}['"]\\s*\\)\\s*\\.\\s*addEventListener\\s*\\(\\s*['"]focus['"]`,
  );
  for (const script of el.ownerDocument.querySelectorAll("script")) {
    const text = script.textContent || "";
    if (pattern.test(text) && /\.focus\s*\(/.test(text)) return true;
  }
  return false;
}

const HIDDEN_SELECTOR = '[aria-hidden="true"]';

function hiddenCandidates(doc: Document): Set<Element> {
  const candidates = new Set<Element>();
  for (const hidden of doc.querySelectorAll(HIDDEN_SELECTOR)) {
    // Skip if it's the body (handled by aria-hidden-body)
    if (hidden === doc.body) continue;

    // Collect focusable elements: both descendants and the element itself
    for (const child of hidden.querySelectorAll(FOCUSABLE_SELECTOR)) candidates.add(child);
    if (hidden.matches(FOCUSABLE_SELECTOR)) candidates.add(hidden);
  }
  return candidates;
}

function redirectsFocus(el: HTMLElement): boolean {
  // Focus sentinel pattern: skip elements positioned off-screen
  // (e.g. position:absolute; top:-999em) or with onfocus handlers
  // that redirect focus. These are used in modal dialog patterns
  // to wrap keyboard focus and are not real focus traps.
  const onfocus = el.getAttribute("onfocus") || "";
  return /\.focus\s*\(/.test(onfocus) || isFocusSentinel(el);
}

// Determine why this element is focusable
function focusReason(el: HTMLElement): string {
  const tabindex = el.getAttribute("tabindex");
  if (tabindex !== null) return `has tabindex="${tabindex}"`;

  const tag = el.tagName.toLowerCase();
  if (tag === "a" && el.hasAttribute("href")) return "is a link with href";
  if (tag === "input") return `is an <input type="${(el as HTMLInputElement).type}">`;
  if (tag === "iframe") return "is an <iframe>";
  if (["button", "select", "textarea"].includes(tag)) return `is a <${tag}>`;
  return `is a natively focusable <${tag}>`;
}

export const ariaHiddenFocus: Rule = {
  id: "aria/aria-hidden-focus",
  category: "aria",
  actRuleIds: ["6cfa84"],
  applicable: (doc) => doc.querySelector(HIDDEN_SELECTOR) !== null,
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "Elements with aria-hidden='true' must not contain focusable elements.",
  guidance:
    "When aria-hidden='true' hides an element from assistive technologies but the element contains focusable children, keyboard users can focus those children but screen reader users won't know they exist. Either remove focusable elements from the hidden region, add tabindex='-1' to them, or remove aria-hidden.",
  run(doc) {
    const violations = [];
    for (const el of hiddenCandidates(doc)) {
      if (!(el instanceof HTMLElement) || !isTabStop(el) || redirectsFocus(el)) continue;

      // Find the aria-hidden ancestor
      const hidden = el.closest(HIDDEN_SELECTOR);
      const ancestor = hidden ? getHtmlSnippet(hidden) : "unknown";
      violations.push(
        createViolation(ariaHiddenFocus.id, el, {
          impact: "serious",
          message: "Focusable element is inside an aria-hidden region.",
          context: `Focusable because: ${focusReason(el)}. aria-hidden ancestor: ${ancestor}`,
          fix: {
            type: "suggest",
            suggestion:
              'Add tabindex="-1" to remove from tab order, or move the element outside the aria-hidden region',
          },
        }),
      );
    }
    return violations;
  },
};
