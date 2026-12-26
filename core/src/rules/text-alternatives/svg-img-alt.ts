import { defineElementRule } from "../define-rule";
import { getExplicitAccessibleName } from "../utils/aria";

/**
 * Get the accessible name of an SVG: explicit name (aria-labelledby,
 * aria-label, title attribute) with a fallback to a child <title> element.
 */
function getSvgAccessibleName(el: Element): string {
  const explicit = getExplicitAccessibleName(el);
  if (explicit) return explicit;

  // <title> element child (SVG-specific naming mechanism)
  return el.querySelector("title")?.textContent?.trim() ?? "";
}

export const svgImgAlt = defineElementRule({
  id: "text-alternatives/svg-img-alt",
  actRuleIds: ["7d6734"],
  wcag: ["1.1.1"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the SVG to understand its content, then add a title element or aria-label.",
  description:
    "SVG elements with an img, graphics-document, or graphics-symbol role must have an accessible name via a <title> element, aria-label, or aria-labelledby.",
  guidance:
    "Inline SVGs with role='img' need accessible names. Add a <title> element as the first child of the SVG (screen readers will announce it), or use aria-label on the SVG element. For complex SVGs, use aria-labelledby referencing both a <title> and <desc> element. Decorative SVGs should use aria-hidden='true' instead.",
  applicable: (doc) =>
    Array.from(doc.querySelectorAll("svg")).some((el) => {
      const role = el.getAttribute("role");
      return role === "img" || role === "image";
    }),
  // Check SVGs with role="img" and child elements with graphics roles
  selector: 'svg[role="img"], [role="graphics-document"], [role="graphics-symbol"]',
  check(el) {
    if (getSvgAccessibleName(el)) return;

    const role = el.getAttribute("role");
    return {
      impact: "serious",
      message: `${el.tagName.toLowerCase()} with role='${role}' has no accessible name.`,
      fix: { type: "add-attribute", attribute: "aria-label", value: "" },
    };
  },
});
