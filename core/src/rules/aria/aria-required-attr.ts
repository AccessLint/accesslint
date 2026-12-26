import { defineElementRule } from "../define-rule";

const REQUIRED_ATTRS: Record<string, string[]> = {
  checkbox: ["aria-checked"],
  combobox: ["aria-expanded", "aria-controls"],
  heading: ["aria-level"],
  menuitemcheckbox: ["aria-checked"],
  menuitemradio: ["aria-checked"],
  meter: ["aria-valuenow"],
  radio: ["aria-checked"],
  scrollbar: ["aria-controls", "aria-valuenow"],
  separator: ["aria-valuenow"], // when focusable
  slider: ["aria-valuenow"],
  switch: ["aria-checked"],
};

/**
 * Host-language state that maps to an ARIA attribute in the accessibility tree
 * per HTML-AAM, so an explicit ARIA attribute is not required.
 * https://www.w3.org/TR/html-aam-1.0/#html-attribute-state-and-property-mappings
 */
const NATIVE_STATE: Record<string, (el: Element) => boolean> = {
  "aria-checked": (el) =>
    el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio"),
  "aria-level": (el) => /^h[1-6]$/i.test(el.tagName),
  "aria-selected": (el) => el instanceof HTMLOptionElement,
  "aria-valuenow": (el) =>
    (el instanceof HTMLInputElement && (el.type === "range" || el.type === "number")) ||
    ["progress", "meter"].includes(el.tagName.toLowerCase()),
};

function hasNativeState(el: Element, attr: string): boolean {
  return NATIVE_STATE[attr]?.(el) ?? false;
}

export const ariaRequiredAttr = defineElementRule({
  id: "aria/aria-required-attr",
  actRuleIds: ["4e8ab6"],
  applicable: (doc) => doc.querySelector("[role]") !== null,
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "Elements with ARIA roles must have all required ARIA attributes.",
  guidance:
    "Some ARIA roles require specific attributes to function correctly. For example, checkbox requires aria-checked, slider requires aria-valuenow, heading requires aria-level. Without these attributes, assistive technologies cannot convey the element's state or value to users. Add the missing required attribute with an appropriate value.",
  selector: "[role]",
  check(el) {
    if (el instanceof HTMLElement && el.style.display === "none") return;
    const role = el.getAttribute("role")!.trim().toLowerCase();
    const required = REQUIRED_ATTRS[role];
    if (!required) return;

    // separator only requires aria-valuenow when focusable (interactive separator)
    if (role === "separator") {
      const tabindex = el.getAttribute("tabindex");
      if (!tabindex || tabindex === "-1") return;
    }

    const missing = required.find((attr) => !el.hasAttribute(attr) && !hasNativeState(el, attr));
    if (!missing) return;

    return {
      impact: "critical",
      message: `Role "${role}" requires attribute "${missing}".`,
      fix: { type: "add-attribute", attribute: missing, value: "" },
    };
  },
});
