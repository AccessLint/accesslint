import { defineElementRule } from "../define-rule";
import { getAccessibleName } from "../utils/aria";

export const summaryName = defineElementRule({
  id: "labels-and-names/summary-name",
  actRuleIds: ["2t702h"],
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "<summary> elements must have an accessible name.",
  guidance:
    "The <summary> element provides the visible label for a <details> disclosure widget. It must have descriptive text content so screen reader users understand what will be revealed when expanded. Add clear, concise text that indicates what content is contained in the details section.",
  applicable: (doc) => doc.querySelector("details > summary") !== null,
  selector: "details > summary:first-of-type",
  check(summary) {
    if (getAccessibleName(summary)) return;

    return {
      impact: "serious",
      message: "<summary> element has no accessible name. Add descriptive text.",
      fix: { type: "add-text-content" },
    };
  },
});
