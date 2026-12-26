import type { Rule } from "../types";
import { getSelector, getHtmlSnippet } from "../utils/selector";
import { isAriaHidden, FOCUSABLE_SELECTOR } from "../utils/aria";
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

export const scrollableRegion: Rule = {
  id: "keyboard-accessible/scrollable-region",
  category: "keyboard-accessible",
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
  run(doc) {
    const violations = [];

    for (const el of doc.querySelectorAll("*")) {
      if (isAriaHidden(el)) continue;
      if (!(el instanceof HTMLElement)) continue;

      // Skip <body> and <html> — inherently scrollable via browser
      const tagName = el.tagName.toLowerCase();
      if (tagName === "body" || tagName === "html") continue;

      // Skip role="presentation" / role="none" — decorative containers
      const role = el.getAttribute("role");
      if (role === "presentation" || role === "none") continue;

      // Skip widget containers that manage their own keyboard interaction
      if (role === "listbox" || role === "menu" || role === "tree" || role === "tabpanel") continue;

      // Check if element is scrollable
      const distance = scrollDistance(el);
      // No overflow at all
      if (distance <= 0) continue;
      // Require meaningful overflow — small overflows (< 14px) are often
      // caused by borders, padding, or sub-pixel rounding, not real content.
      if (distance < 14) continue;
      // Skip elements under 64x64px — too small to be meaningful scroll regions
      if (el.clientWidth < 64 && el.clientHeight < 64) continue;
      // Skip scrollable regions with no meaningful content
      // (e.g. decorative scrollbar illustrations with only spacer elements)
      const textLen = el.textContent?.trim().length ?? 0;
      const hasMedia = el.querySelector("img, svg, video, canvas, picture") !== null;
      if (textLen === 0 && !hasMedia) continue;

      // Check if it's focusable
      if (el.tabIndex >= 0) continue;
      if (
        doc.activeElement === el &&
        !el.hasAttribute("tabindex") &&
        el.matches(":focus-visible")
      ) {
        continue;
      }

      // Check if it contains focusable elements
      const hasTabStop = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).some(
        (child) =>
          (!child.hasAttribute("tabindex") || child.tabIndex >= 0) &&
          !child.matches(":disabled") &&
          !child.closest("[inert]") &&
          child.checkVisibility?.({ visibilityProperty: true }) !== false,
      );
      if (hasTabStop) continue;

      violations.push({
        ruleId: "keyboard-accessible/scrollable-region",
        selector: getSelector(el),
        html: getHtmlSnippet(el),
        impact: "serious" as const,
        message: el.hasAttribute("tabindex")
          ? "Scrollable region is not keyboard accessible. Add tabindex='0' or include focusable elements."
          : "Verify that Tab reaches this region and the arrow keys scroll its content.",
      });
    }

    return violations;
  },
};
