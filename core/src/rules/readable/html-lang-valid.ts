import { defineDocumentRule } from "../define-rule";
import { getHtmlSnippet } from "../utils/selector";
import { hasHtmlRoot, isValidLangTag } from "./constants";

export const htmlLangValid = defineDocumentRule({
  id: "readable/html-lang-valid",
  actRuleIds: ["bf051a"],
  wcag: ["3.1.1"],
  level: "A",
  tags: ["page-level"],
  fixability: "mechanical",
  description: "The lang attribute on <html> must have a valid value.",
  guidance:
    "The lang attribute must use a valid BCP 47 language tag. Use a 2 or 3 letter language code (e.g., 'en', 'fr', 'zh'), optionally followed by a region code (e.g., 'en-US', 'pt-BR'). Invalid tags prevent screen readers from correctly pronouncing content.",
  applicable: hasHtmlRoot,
  check(doc) {
    const lang = doc.documentElement.getAttribute("lang")?.trim();
    if (!lang || isValidLangTag(lang)) return;
    return {
      html: getHtmlSnippet(doc.documentElement),
      impact: "serious",
      message: `Invalid lang attribute value "${lang}".`,
      fix: { type: "set-attribute", attribute: "lang", value: "en" },
    };
  },
});
