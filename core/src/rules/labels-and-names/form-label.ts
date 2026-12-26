import { defineElementRule } from "../define-rule";
import { getAccessibleName, getLabelledByText, isComputedHidden } from "../utils/aria";
import {
  NATIVE_LABELABLE_SELECTOR,
  getAssociatedLabelText,
  NAME_FROM_AUTHOR_ROLES,
  NAME_FROM_CONTENT_ROLES,
  INPUT_FIELD_SELECTOR,
  TOGGLE_FIELD_SELECTOR,
} from "./form-constants";

// Widget roles that constitute form fields (per ACT rule e086e5)
const WIDGET_ROLE_SELECTOR = `${INPUT_FIELD_SELECTOR}, ${TOGGLE_FIELD_SELECTOR}`;

/**
 * Get accessible name for form fields, respecting "name from content" vs
 * "name from author" per the ARIA spec.  For "name from author" roles
 * (textbox, combobox, etc.) and native <select>, text content is NOT a
 * valid accessible name source.
 */
function getFormFieldName(el: Element, role: string | undefined): string {
  // "Name from content" widget roles: full computation is fine
  if (role && NAME_FROM_CONTENT_ROLES.has(role)) {
    return getAccessibleName(el);
  }

  // Native input/textarea without a "name from author" role override:
  // standard computation already excludes text content for inputs
  const isNativeInput = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  if (isNativeInput && (!role || !NAME_FROM_AUTHOR_ROLES.has(role))) {
    return getAccessibleName(el);
  }

  // "Name from author" roles and native <select>: compute without text content
  return getAuthorProvidedName(el, isNativeInput);
}

function getAuthorProvidedName(el: Element, isNativeInput: boolean): string {
  // 1. aria-labelledby
  const labelledBy = getLabelledByText(el);
  if (labelledBy) return labelledBy;

  // 2. aria-label
  const ariaLabel = el.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;

  // 3. <label> association (only for native labelable elements)
  if (isNativeInput || el instanceof HTMLSelectElement) {
    const labelText = getAssociatedLabelText(el);
    if (labelText) return labelText;
  }

  // 4. title
  const title = el.getAttribute("title")?.trim();
  if (title) return title;

  // 5. placeholder (native input/textarea only)
  return isNativeInput ? (el.getAttribute("placeholder")?.trim() ?? "") : "";
}

function getFieldContext(input: Element, role: string | undefined): string | undefined {
  const parts: string[] = [];
  const type = input.getAttribute("type");
  if (type && input.tagName.toLowerCase() === "input") parts.push(`type: ${type}`);
  const name = input.getAttribute("name");
  if (name) parts.push(`name: "${name}"`);
  const placeholder = input.getAttribute("placeholder");
  if (placeholder) parts.push(`placeholder: "${placeholder}"`);
  if (role) parts.push(`role: ${role}`);
  if (input.id) parts.push(`id: "${input.id}"`);
  return parts.length ? parts.join(", ") : undefined;
}

export const formLabel = defineElementRule({
  id: "labels-and-names/form-label",
  actRuleIds: ["e086e5"],
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the form to see visual label placement relative to the input, then associate them with a label element or aria-labelledby.",
  description: "Form elements must have labels. Use <label>, aria-label, or aria-labelledby.",
  guidance:
    "Every form input needs an accessible label so users understand what information to enter. Use a <label> element with a for attribute matching the input's id, wrap the input in a <label>, or use aria-label/aria-labelledby for custom components. Placeholders are not sufficient as labels since they disappear when typing. Labels should describe the information requested, not the field type (e.g., 'Email address', 'Search', 'Phone number').",
  applicable: (doc) =>
    Array.from(doc.querySelectorAll('input:not([type="hidden"]), select, textarea')).some(
      (el) => (el as HTMLElement).style?.display !== "none",
    ),
  selector: `${NATIVE_LABELABLE_SELECTOR}, ${WIDGET_ROLE_SELECTOR}`,
  check(input) {
    if (isComputedHidden(input)) return;

    // Skip elements with presentation/none role
    const role = input.getAttribute("role")?.trim().toLowerCase();
    if (role === "presentation" || role === "none") return;

    if (getFormFieldName(input, role)) return;

    return {
      impact: "critical",
      message: "Form element has no accessible label.",
      context: getFieldContext(input, role),
      fix: {
        type: "suggest",
        suggestion:
          "Add a <label> element associated via the for attribute, or add an aria-label attribute",
      },
    };
  },
});
