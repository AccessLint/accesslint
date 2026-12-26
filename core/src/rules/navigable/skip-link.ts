import { defineElementRule } from "../define-rule";
import { getAccessibleTextContent } from "../utils/aria";

const SKIP_LINK_TERMS = ["skip", "jump", "main content", "navigation"];

export const skipLink = defineElementRule({
  id: "navigable/skip-link",
  wcag: ["2.4.1"],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "mechanical",
  description: "Skip links must point to a valid target on the page.",
  guidance:
    "Skip links allow keyboard users to bypass repetitive navigation and jump directly to main content. The skip link should be the first focusable element on the page, link to the main content (e.g., href='#main'), and become visible when focused. It can be visually hidden until focused using CSS.",
  // Find skip-link candidates: same-page anchor links near the top of the
  // page whose text suggests a "skip to …" purpose.  Only validate that
  // their targets exist — absence of a skip link is covered by the
  // separate "bypass" rule.
  selector: 'a[href^="#"]',
  skipAriaHidden: false,
  check(anchor, doc) {
    const targetId = anchor.getAttribute("href")?.slice(1);
    if (!targetId) return;

    const text = getAccessibleTextContent(anchor).toLowerCase();
    if (!SKIP_LINK_TERMS.some((term) => text.includes(term))) return;

    // Validate the target exists
    if (doc.getElementById(targetId)) return;
    return {
      impact: "moderate",
      message: `Skip link points to "#${targetId}" which does not exist on the page.`,
    };
  },
});
