import type { Rule } from "../types";
import { createViolation } from "../define-rule";
import { getHtmlSnippet } from "../utils/selector";
import { collectActiveIdRefs, getReferenceAttribute } from "./id-ref-constants";

function isHiddenDuplicate(element: Element): boolean {
  if (!(element instanceof HTMLElement)) return false;
  return (
    element.hidden || element.style.display === "none" || element.style.visibility === "hidden"
  );
}

export const duplicateIdAria: Rule = {
  id: "labels-and-names/duplicate-id-aria",
  category: "labels-and-names",
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "IDs used in ARIA and label associations must be unique to avoid broken references.",
  guidance:
    "When aria-labelledby, aria-describedby, aria-controls, or label[for] reference a duplicate ID, only the first matching element is used. This breaks the intended relationship and may leave controls unnamed or descriptions missing. Ensure IDs referenced by ARIA attributes and label associations are unique throughout the document.",
  run(doc) {
    const violations = [];
    const activeRefs = collectActiveIdRefs(doc);

    // Count visible elements per referenced ID.
    // Skip elements hidden via display:none or visibility:hidden — responsive
    // sites often duplicate components for mobile/desktop with matching IDs,
    // but only one is visible at a time.
    const firstById = new Map<string, Element>();
    const reportedIds = new Set<string>();
    for (const element of doc.querySelectorAll("[id]")) {
      const id = element.id;
      if (!activeRefs.has(id) || reportedIds.has(id)) continue;
      const first = firstById.get(id);
      if (!first) {
        firstById.set(id, element);
        continue;
      }
      if (isHiddenDuplicate(element)) continue;
      reportedIds.add(id);

      const attribute = getReferenceAttribute(doc, id);
      const context = `First element: ${getHtmlSnippet(first)}`;
      violations.push(
        createViolation(duplicateIdAria.id, element, {
          element,
          impact: "critical",
          message: `Duplicate ID "${id}" referenced by ${attribute ?? "an accessibility attribute"}.`,
          context: attribute ? `${context}\nReferenced by: ${attribute}` : context,
          fix: {
            type: "suggest",
            suggestion:
              "Change the duplicate ID to a unique value so the ARIA or label reference points to the correct element",
          },
        }),
      );
    }
    return violations;
  },
};
