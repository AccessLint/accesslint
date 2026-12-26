import { createViolation } from "../define-rule";
import type { Rule, Violation } from "../types";
import { getAccessibleName, isAriaHidden } from "../utils/aria";

const landmarkTypes = [
  { selector: 'nav, [role="navigation"]', type: "navigation" },
  { selector: 'aside, [role="complementary"]', type: "complementary" },
  {
    selector: 'section[aria-label], section[aria-labelledby], [role="region"]',
    type: "region",
  },
  {
    selector: 'form[aria-label], form[aria-labelledby], [role="form"], [role="search"]',
    type: "form",
  },
];

function groupByName(landmarks: Element[]): Map<string, Element[]> {
  const groups = new Map<string, Element[]>();
  for (const landmark of landmarks) {
    const name = getAccessibleName(landmark).toLowerCase();
    const group = groups.get(name);
    if (group) group.push(landmark);
    else groups.set(name, [landmark]);
  }
  return groups;
}

export const landmarkUnique: Rule = {
  id: "landmarks/landmark-unique",
  category: "landmarks",
  wcag: [],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "contextual",
  description: "Landmarks should have unique labels when there are multiple of the same type.",
  guidance:
    "When a page has multiple landmarks of the same type (e.g., multiple nav elements), each should have a unique accessible name via aria-label or aria-labelledby. This helps screen reader users distinguish between them (e.g., 'Main navigation' vs 'Footer navigation').",
  run(doc) {
    const violations: Violation[] = [];
    for (const { selector, type } of landmarkTypes) {
      const landmarks = Array.from(doc.querySelectorAll(selector)).filter(
        (element) => !isAriaHidden(element),
      );
      if (landmarks.length <= 1) continue;

      for (const [name, elements] of groupByName(landmarks)) {
        if (elements.length <= 1) continue;
        const message = name
          ? `Multiple ${type} landmarks have the same label "${name}".`
          : `Multiple ${type} landmarks have no label. Add unique aria-label attributes.`;

        // All elements with duplicate (or empty) names are violations
        for (const element of elements.slice(1)) {
          violations.push(
            createViolation(landmarkUnique.id, element, { impact: "moderate", message }),
          );
        }
      }
    }
    return violations;
  },
};
