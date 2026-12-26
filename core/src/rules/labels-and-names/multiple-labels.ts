import { defineElementRule } from "../define-rule";
import { explicitLabels } from "../utils/labels";

export const multipleLabels = defineElementRule({
  id: "labels-and-names/multiple-labels",
  wcag: ["4.1.2"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  description: "Form fields should not have multiple label elements.",
  guidance:
    "When a form field has multiple <label> elements pointing to it, assistive technologies may announce only one label or behave inconsistently. Use a single <label> and combine any additional text into it, or use aria-describedby for supplementary information.",
  selector: 'input:not([type="hidden"]), textarea, select',
  check(input, doc) {
    if (!input.id) return;

    // Count labels pointing to this input
    const labels = explicitLabels(doc, input.id);

    // Also check for wrapping labels — only count <label> ancestors that
    // have no `for` attribute (a label with `for` is already counted above
    // if it points here, or labels a different element if it points elsewhere).
    const wrappingLabel = input.closest("label:not([for])"); // only the closest wrapping label applies per spec
    const totalLabels = labels.length + (wrappingLabel ? 1 : 0);
    if (totalLabels <= 1) return;

    return {
      impact: "moderate",
      message: `Form field has ${totalLabels} labels. Use a single label element.`,
      fix: {
        type: "suggest",
        suggestion:
          "Consolidate multiple labels into a single <label> element, and use aria-describedby for supplementary text",
      },
    };
  },
});
