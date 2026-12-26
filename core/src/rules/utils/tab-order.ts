import { isInert } from "./aria";

/**
 * Check if an element is actually visible and reachable in the current state.
 * Elements in closed modals/menus often have aria-hidden on the container
 * but are also hidden via display:none or visibility:hidden. These are not
 * truly focusable and should not be flagged.
 */
function isActuallyVisible(el: HTMLElement): boolean {
  let current: HTMLElement | null = el;
  const doc = el.ownerDocument;
  const view = doc.defaultView;
  if (view && el.checkVisibility && el.localName !== "area") {
    return el.checkVisibility({ visibilityProperty: true });
  }
  while (current) {
    // Check inline styles first (fast path)
    if (current.hidden || current.style.display === "none") return false;
    if (current.style.visibility === "hidden") return false;
    // Check computed styles if view is available
    if (view) {
      const computed = view.getComputedStyle(current);
      if (current === el && computed.display === "contents") return false;
      if (computed.display === "none") return false;
      if (computed.visibility === "hidden") return false;
    }
    current = current.parentElement;
  }
  return true;
}

function disabledByFieldset(el: HTMLElement): boolean {
  if (!el.matches("button, input, select, textarea")) return false;

  let fieldset = el.closest("fieldset[disabled]");
  while (fieldset) {
    const legend = fieldset.querySelector(":scope > legend");
    if (!legend?.contains(el)) return true;
    fieldset = fieldset.parentElement?.closest("fieldset[disabled]") ?? null;
  }
  return false;
}

// Check if element is actually focusable (not disabled, not hidden)
export function isTabStop(el: HTMLElement): boolean {
  // Skip elements with tabindex="-1" as they're not in tab order
  if (el.hasAttribute("tabindex") && el.tabIndex < 0) return false;

  // Skip disabled elements
  if (el.matches(":disabled") || disabledByFieldset(el)) return false;

  // Skip hidden inputs
  if (el.localName === "input" && el.getAttribute("type")?.toLowerCase() === "hidden") return false;

  // Skip elements that are not actually visible/reachable — common
  // pattern: modals/menus closed with aria-hidden that also hide
  // content via display:none or visibility:hidden.
  return isActuallyVisible(el) && !isInert(el);
}
