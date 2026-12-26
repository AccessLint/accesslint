import { createViolation } from "../define-rule";
import type { Rule, Violation } from "../types";
import { isComputedHidden, getAccessibleTextContent } from "../utils/aria";
import { LANDMARK_SELECTOR } from "./constants";

function hasUncontainedContent(child: Element): boolean {
  if (isComputedHidden(child)) return false;

  // Skip links are allowed outside landmarks
  if (child.matches('a[href^="#"]')) return false;

  // Check if it's a landmark or inside one
  if (child.matches(LANDMARK_SELECTOR) || !child.textContent?.trim()) return false;

  // Check if this element contains landmarks (wrapper divs are ok)
  if (child.querySelector(LANDMARK_SELECTOR)) return false;
  return Boolean(getAccessibleTextContent(child).trim());
}

export const region: Rule = {
  id: "landmarks/region",
  category: "landmarks",
  wcag: [],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "contextual",
  description: "All page content should be contained within landmarks.",
  guidance:
    "Screen reader users navigate pages by landmarks. Content outside landmarks is harder to find and understand. Wrap all visible content in appropriate landmarks: <header>, <nav>, <main>, <aside>, <footer>, or <section> with a label. Skip links may exist outside landmarks.",
  run(doc) {
    const violations: Violation[] = [];
    if (!doc.body) return violations;

    // Walk through direct children of body
    for (const child of doc.body.children) {
      if (!hasUncontainedContent(child)) continue;
      violations.push(
        createViolation(region.id, child, {
          impact: "moderate",
          message: "Content is not contained within a landmark region.",
        }),
      );
    }
    return violations;
  },
};
