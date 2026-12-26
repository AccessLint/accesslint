import { defineElementRule } from "../define-rule";
import { NATIVE_LABELABLE_SELECTOR, hasAriaOrNativeLabel } from "./form-constants";

export const labelPlaceholderOnly = defineElementRule({
  id: "labels-and-names/label-placeholder-only",
  wcag: ["3.3.2"],
  level: "A",
  tags: [],
  fixability: "contextual",
  description: "Form elements should not use placeholder attribute as the only accessible name.",
  guidance:
    "The placeholder attribute disappears as soon as the user begins typing, making it unreliable as a label. Users may forget the field's purpose mid-entry, and placeholders are often rendered with low contrast. Use a visible <label> element, aria-label, or aria-labelledby instead. Placeholder can supplement a label but should not replace it.",
  selector: NATIVE_LABELABLE_SELECTOR,
  check(input) {
    // Only applies to elements that support placeholder
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
    if (!input.getAttribute("placeholder")?.trim()) return;
    if (input.getAttribute("title")?.trim() || hasAriaOrNativeLabel(input)) return;

    return {
      impact: "serious",
      message:
        "Form element uses placeholder as only label. Use <label>, aria-label, or aria-labelledby instead.",
      fix: {
        type: "suggest",
        suggestion:
          "Add a visible <label> element or aria-label attribute, and optionally keep the placeholder as supplementary hint text",
      },
    };
  },
});
