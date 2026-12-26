import { defineElementRule } from "../define-rule";
import { FOCUSABLE_SELECTOR } from "../utils/aria";
import { getCachedComputedStyle } from "../utils/color";

export function scrollDistance(el: Element): number {
  const { overflowX, overflowY } = getCachedComputedStyle(el);
  const horizontal = overflowX === "scroll" || overflowX === "auto";
  const vertical = overflowY === "scroll" || overflowY === "auto";
  if (!horizontal && !vertical) return 0;

  // Check if it actually has scrollable content.
  // In real browsers, scroll metrics reflect actual layout overflow.
  // In DOM-only environments (happy-dom / jsdom) there is no layout engine,
  // so scrollHeight === clientHeight === 0 and we skip these elements.
  return Math.max(
    horizontal ? el.scrollWidth - el.clientWidth : 0,
    vertical ? el.scrollHeight - el.clientHeight : 0,
  );
}

const EXEMPT_ROLES = new Set([
  // Skip role="presentation" / role="none" — decorative containers
  "presentation",
  "none",
  // Skip widget containers that manage their own keyboard interaction
  "listbox",
  "menu",
  "tree",
  "tabpanel",
]);

function isScrollableRegion(el: HTMLElement): boolean {
  // Skip <body> and <html> — inherently scrollable via browser
  const tagName = el.tagName.toLowerCase();
  if (tagName === "body" || tagName === "html") return false;
  const role = el.getAttribute("role");
  if (role && EXEMPT_ROLES.has(role)) return false;

  // Check if element is scrollable
  const distance = scrollDistance(el);
  // No overflow at all
  if (distance <= 0) return false;
  // Require meaningful overflow — small overflows (< 14px) are often
  // caused by borders, padding, or sub-pixel rounding, not real content.
  if (distance < 14) return false;
  // Skip elements under 64x64px — too small to be meaningful scroll regions
  if (el.clientWidth < 64 && el.clientHeight < 64) return false;
  // Skip scrollable regions with no meaningful content
  // (e.g. decorative scrollbar illustrations with only spacer elements)
  return Boolean(el.textContent?.trim() || el.querySelector("img, svg, video, canvas, picture"));
}

function hasKeyboardAccess(el: HTMLElement, doc: Document): boolean {
  // Check if it's focusable
  if (el.tabIndex >= 0) return true;
  if (doc.activeElement === el && !el.hasAttribute("tabindex") && el.matches(":focus-visible")) {
    return true;
  }

  // Check if it contains focusable elements
  return Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).some(
    (child) =>
      (!child.hasAttribute("tabindex") || child.tabIndex >= 0) &&
      !child.matches(":disabled") &&
      !child.closest("[inert]") &&
      child.checkVisibility?.({ visibilityProperty: true }) !== false,
  );
}

export const scrollableRegion = defineElementRule({
  id: "keyboard-accessible/scrollable-region",
  actRuleIds: ["0ssw9k"],
  wcag: ["2.1.1"],
  level: "A",
  fixability: "contextual",
  browserHint: "Tab to the scrollable region and verify keyboard scrolling works with arrow keys.",
  description: "Scrollable regions must be keyboard accessible.",
  guidance:
    "Some browsers include scrollable regions in the tab order automatically. Use Tab and the arrow keys to check access. If the keyboard cannot reach the content, add tabindex='0' to the region or provide a reachable control inside it.",
  applicable: (doc) =>
    doc.querySelector(
      '[style*="overflow: auto"], [style*="overflow: scroll"], [style*="overflow-y: auto"], [style*="overflow-y: scroll"], [style*="overflow:auto"], [style*="overflow:scroll"]',
    ) !== null,
  selector: "*",
  check(el, doc) {
    if (!(el instanceof HTMLElement) || !isScrollableRegion(el)) return;
    if (hasKeyboardAccess(el, doc)) return;

    return {
      impact: "serious",
      message: el.hasAttribute("tabindex")
        ? "Scrollable region is not keyboard accessible. Add tabindex='0' or include focusable elements."
        : "Verify that Tab reaches this region and the arrow keys scroll its content.",
    };
  },
});
