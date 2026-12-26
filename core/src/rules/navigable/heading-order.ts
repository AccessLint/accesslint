import { createViolation } from "../define-rule";
import type { Rule, Violation } from "../types";
import { getHtmlSnippet } from "../utils/selector";
import { isComputedHidden } from "../utils/aria";

function headingLevel(heading: Element): number {
  return parseInt(heading.getAttribute("aria-level") ?? heading.tagName[1], 10);
}

export const headingOrder: Rule = {
  id: "navigable/heading-order",
  category: "navigable",
  wcag: [],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  browserHint:
    "Screenshot the page to see the visual hierarchy, then take an accessibility tree snapshot to map heading levels to visual sections.",
  description:
    "Heading levels should increase by one; skipping levels (e.g. h2 to h4) makes navigation harder.",
  guidance:
    "Screen reader users navigate by headings to understand page structure. Skipping levels (h2 to h4) suggests missing content and creates confusion. Start with h1 for the page title, then use h2 for main sections, h3 for subsections, etc. You can go back up (h3 to h2) when starting a new section.",
  run(doc) {
    const violations: Violation[] = [];
    const headings = doc.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]');
    let previous: { element: Element; level: number } | undefined;
    for (const heading of headings) {
      if (isComputedHidden(heading)) continue;
      const level = headingLevel(heading);
      if (previous && previous.level > 0 && level > previous.level + 1) {
        const expected = previous.level + 1;
        violations.push(
          createViolation(headingOrder.id, heading, {
            impact: "moderate",
            message: `Heading level ${level} skipped from level ${previous.level}. Use h${expected} instead.`,
            context: `Previous heading: ${getHtmlSnippet(previous.element)}`,
            fix: {
              type: "suggest",
              suggestion: `Change this heading to an h${expected} element to maintain proper heading hierarchy`,
            },
          }),
        );
      }
      previous = { element: heading, level };
    }
    return violations;
  },
};
