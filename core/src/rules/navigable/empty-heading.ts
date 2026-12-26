import { defineElementRule } from "../define-rule";
import { getAccessibleName } from "../utils/aria";

export const emptyHeading = defineElementRule({
  id: "navigable/empty-heading",
  actRuleIds: ["ffd0e9"],
  wcag: ["2.4.6"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  browserHint:
    "Screenshot the heading area to verify it's visually empty, then add meaningful text or remove the heading element.",
  description: "Headings must have discernible text.",
  guidance:
    "Screen reader users navigate pages by headings, so empty headings create confusing navigation points. Ensure all headings contain visible text or accessible names. If a heading is used purely for visual styling, use CSS instead of heading elements.",
  selector: 'h1, h2, h3, h4, h5, h6, [role="heading"]',
  check(heading) {
    if (getAccessibleName(heading)) return;

    // Sample nearby content for heading text suggestion
    const nearby = heading.nextElementSibling?.textContent
      ?.trim()
      .replace(/\s+/g, " ")
      .slice(0, 100);
    return {
      impact: "minor",
      message: "Heading is empty. Add text content or remove the heading element.",
      context: nearby ? `Following content: "${nearby}"` : undefined,
      fix: { type: "add-text-content" },
    };
  },
});
