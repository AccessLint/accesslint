import { defineElementRule } from "../define-rule";
import { NATIVE_LABELABLE_SELECTOR, hasAriaOrNativeLabel } from "./form-constants";

export const labelTitleOnly = defineElementRule({
  id: "labels-and-names/label-title-only",
  wcag: ["4.1.2"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  description: "Form elements should not use title attribute as the only accessible name.",
  guidance:
    "The title attribute is unreliable as a label because it only appears on hover/focus (not visible to touch users) and is often ignored by assistive technologies. Use a visible <label> element, aria-label, or aria-labelledby instead. Title can supplement a label but should not replace it.",
  selector: NATIVE_LABELABLE_SELECTOR,
  check(input) {
    if (!input.getAttribute("title")?.trim()) return;
    if (hasAriaOrNativeLabel(input)) return;

    // Violation if only title is used
    return {
      impact: "serious",
      message:
        "Form element uses title attribute as only label. Use <label>, aria-label, or aria-labelledby instead.",
      fix: {
        type: "suggest",
        suggestion:
          "Add a visible <label> element or aria-label attribute, and optionally keep the title as supplementary text",
      },
    };
  },
});
