import { defineElementRule } from "../define-rule";
import { getAccessibleName, isComputedHidden } from "../utils/aria";

export const inputButtonName = defineElementRule({
  id: "labels-and-names/input-button-name",
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the button to see its visual purpose, then set value or aria-label to describe the action.",
  description:
    "Input buttons must have discernible text via value, aria-label, or aria-labelledby.",
  guidance:
    "Input buttons (<input type='submit'>, type='button', type='reset'>) need accessible names so users know what action the button performs. Add a value attribute with descriptive text (e.g., value='Submit Form'), or use aria-label if the value must differ from the accessible name.",
  selector: 'input[type="submit"], input[type="button"], input[type="reset"]',
  check(input) {
    if (isComputedHidden(input)) return;
    const value = input.getAttribute("value")?.trim();
    // submit and reset inputs have browser-default labels when value is absent
    const type = input.getAttribute("type")?.toLowerCase();
    const hasDefaultLabel = (type === "submit" || type === "reset") && !input.hasAttribute("value");
    if (value || hasDefaultLabel || getAccessibleName(input)) return;

    return {
      impact: "critical",
      message: "Input button has no discernible text.",
      fix: { type: "add-attribute", attribute: "value", value: "" },
    };
  },
});
