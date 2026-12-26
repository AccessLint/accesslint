import { defineElementRule } from "../define-rule";
import { getAccessibleName, isComputedHidden, isInShadowDOM } from "../utils/aria";

export const ariaCommandName = defineElementRule({
  id: "labels-and-names/aria-command-name",
  actRuleIds: ["m6b1q3"],
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "ARIA commands must have an accessible name.",
  guidance:
    "Interactive ARIA command roles (button, link, menuitem) must have accessible names so users know what action they perform. Add visible text content, aria-label, or aria-labelledby to provide a name.",
  applicable: (doc) =>
    doc.querySelector('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]') !==
    null,
  // Check elements with command roles
  selector: '[role="button"], [role="link"], [role="menuitem"]',
  check(el) {
    if (isComputedHidden(el)) return;
    // Skip shadow DOM elements — name resolution can't reliably cross shadow boundaries
    if (isInShadowDOM(el)) return;

    // Skip native elements handled by other rules, UNLESS the explicit
    // role is menuitem (ACT m6b1q3 — a <button role="menuitem"> is a
    // command that this rule must check).
    const tagName = el.tagName.toLowerCase();
    const isNativeCommand = tagName === "button" || tagName === "a";
    if (isNativeCommand && el.getAttribute("role") !== "menuitem") return;

    if (getAccessibleName(el)) return;

    // Check for img alt inside
    const img = el.querySelector("img[alt]");
    if (img?.getAttribute("alt")?.trim()) return;

    return {
      impact: "serious",
      message: "ARIA command has no accessible name.",
      fix: { type: "add-attribute", attribute: "aria-label", value: "" },
    };
  },
});
