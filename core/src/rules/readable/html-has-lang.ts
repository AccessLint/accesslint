import { defineDocumentRule } from "../define-rule";
import { getSelector, getHtmlSnippet } from "../utils/selector";
import { hasHtmlRoot } from "./constants";

function containsOnlySvgOrMath(doc: Document): boolean {
  if (doc.doctype || !doc.body?.children.length) return false;
  return Array.from(doc.body.children).every((child) => {
    const tag = child.tagName.toLowerCase();
    return tag === "svg" || tag === "math";
  });
}

export const htmlHasLang = defineDocumentRule({
  id: "readable/html-has-lang",
  actRuleIds: ["b5c3f8"],
  wcag: ["3.1.1"],
  level: "A",
  tags: ["page-level"],
  fixability: "mechanical",
  description: "The <html> element must have a lang attribute.",
  guidance:
    "Screen readers use the lang attribute to determine which language rules and pronunciation to use. Without it, content may be mispronounced. Set lang to the primary language of the page using a BCP 47 code (e.g., 'en' for English, 'es' for Spanish, 'fr' for French, 'de' for German, 'ja' for Japanese, 'zh' for Chinese, 'pt' for Portuguese, 'ar' for Arabic).",
  applicable: hasHtmlRoot,
  check(doc) {
    // Only applies to HTML documents (not SVG or MathML roots)
    if (!hasHtmlRoot(doc)) return;
    // Skip non-HTML documents (SVG or MathML parsed as text/html by DOMParser)
    if (containsOnlySvgOrMath(doc)) return;

    const html = doc.documentElement;
    if (html.getAttribute("lang")?.trim()) return;

    // Sample visible text to help determine language
    const sample = doc.body?.textContent?.trim().replace(/\s+/g, " ").slice(0, 200);
    return {
      selector: getSelector(html),
      html: getHtmlSnippet(html),
      impact: "serious",
      message: "<html> element missing lang attribute.",
      context: sample ? `Page text sample: "${sample}"` : undefined,
      fix: { type: "add-attribute", attribute: "lang", value: "en" },
    };
  },
});
