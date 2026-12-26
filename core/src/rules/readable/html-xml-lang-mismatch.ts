import { defineDocumentRule } from "../define-rule";
import { getHtmlSnippet } from "../utils/selector";

export const htmlXmlLangMismatch = defineDocumentRule({
  id: "readable/html-xml-lang-mismatch",
  wcag: ["3.1.1"],
  level: "A",
  tags: ["page-level"],
  fixability: "mechanical",
  description: "The lang and xml:lang attributes on <html> must match.",
  guidance:
    "In XHTML documents, if both lang and xml:lang are present, they must specify the same base language. Mismatched values confuse assistive technologies. Either remove xml:lang (preferred for HTML5) or ensure both attributes have identical values.",
  check(doc) {
    const html = doc.documentElement;
    const lang = html.getAttribute("lang")?.trim().toLowerCase();
    const xmlLang = html.getAttribute("xml:lang")?.trim().toLowerCase();
    if (!lang || !xmlLang) return;

    // Extract primary language subtag for comparison
    const langPrimary = lang.split("-")[0];
    const xmlLangPrimary = xmlLang.split("-")[0];
    if (langPrimary === xmlLangPrimary) return;

    return {
      html: getHtmlSnippet(html),
      impact: "moderate",
      message: `lang="${lang}" and xml:lang="${xmlLang}" do not match.`,
      fix: { type: "remove-attribute", attribute: "xml:lang" },
    };
  },
});
