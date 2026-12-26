import { defineDocumentRule } from "../define-rule";
import { getAccessibleName } from "../utils/aria";

function hasNamedLevelOneHeading(doc: Document): boolean {
  const h1 = doc.querySelector("h1");
  if (h1 && getAccessibleName(h1)) return true;

  // Check for role="heading" with aria-level="1"
  for (const heading of doc.querySelectorAll('[role="heading"][aria-level="1"]')) {
    if (getAccessibleName(heading)) return true;
  }
  return false;
}

export const pageHasHeadingOne = defineDocumentRule({
  id: "navigable/page-has-heading-one",
  wcag: [],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "contextual",
  description: "Page should contain a level-one heading.",
  guidance:
    "A level-one heading (<h1> or role='heading' with aria-level='1') helps users understand the page topic and provides a landmark for screen reader navigation. Each page should have at least one level-one heading that describes the main content, typically matching or similar to the page title.",
  check(doc) {
    if (hasNamedLevelOneHeading(doc)) return;

    // Gather context for h1 suggestion
    const parts: string[] = [];
    const title = doc.querySelector("title")?.textContent?.trim();
    if (title) parts.push(`Page title: "${title}"`);
    const text = doc.querySelector("main")?.textContent?.trim().replace(/\s+/g, " ");
    if (text) parts.push(`Main content: "${text.slice(0, 100)}"`);

    return {
      impact: "moderate",
      message: "Page does not contain a level-one heading.",
      context: parts.length > 0 ? parts.join(", ") : undefined,
    };
  },
});
