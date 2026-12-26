import { defineElementRule } from "../define-rule";
import { getAccessibleName } from "../utils/aria";

export const roleImgAlt = defineElementRule({
  id: "text-alternatives/role-img-alt",
  actRuleIds: ["23a2a8"],
  wcag: ["1.1.1"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the element to see its visual appearance, then provide an aria-label describing what it represents.",
  description: "Elements with role='img' must have an accessible name.",
  guidance:
    "When you assign role='img' to an element (like a div containing icon fonts or CSS backgrounds), you must provide an accessible name via aria-label or aria-labelledby. Without this, screen reader users have no way to understand what the image represents. If the image is decorative, use role='presentation' or role='none' instead.",
  applicable: (doc) => doc.querySelector('[role="img"]') !== null,
  selector: '[role="img"]',
  check(el) {
    const tagName = el.tagName.toLowerCase();
    // SVG with role="img" is handled by svg-img-alt rule
    if (tagName === "svg") return;

    // Native img elements don't need this check (handled by img-alt)
    if (tagName === "img") return;

    if (getAccessibleName(el)) return;

    return {
      impact: "serious",
      message: "Element with role='img' has no accessible name. Add aria-label or aria-labelledby.",
      fix: { type: "add-attribute", attribute: "aria-label", value: "" },
    };
  },
});
