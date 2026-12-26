import { defineDocumentRule } from "../define-rule";

function isHtmlDocument(doc: Document): boolean {
  return doc.documentElement?.localName === "html";
}

// Sample visible content for title suggestion
function titleContext(doc: Document): string | undefined {
  const heading = doc.querySelector("h1")?.textContent?.trim();
  if (heading) return `h1: "${heading.slice(0, 100)}"`;

  const text = doc.body?.textContent?.trim().replace(/\s+/g, " ");
  if (text) return `Page text: "${text.slice(0, 150)}"`;
}

export const documentTitle = defineDocumentRule({
  id: "navigable/document-title",
  actRuleIds: ["2779a5"],
  wcag: ["2.4.2"],
  level: "A",
  tags: ["page-level"],
  fixability: "contextual",
  description:
    "Documents must have a <title> element to provide users with an overview of content.",
  guidance:
    "Screen reader users rely on page titles to identify and navigate between tabs/windows. Add a descriptive <title> element in <head> that summarizes the page purpose. Keep titles unique across the site, placing specific content before the site name (e.g., 'Contact Us - Acme Corp').",
  applicable: isHtmlDocument,
  check(doc) {
    if (!isHtmlDocument(doc)) return;
    const title = Array.from(doc.querySelectorAll("title")).find(
      (element) => element.namespaceURI === doc.documentElement.namespaceURI,
    );
    if (title?.textContent?.trim()) return;

    return {
      impact: "serious",
      message: title
        ? "Document <title> element is empty."
        : "Document is missing a <title> element.",
      context: titleContext(doc),
      fix: { type: "add-element", tag: "title", parent: "head", textContent: "" },
    };
  },
});
