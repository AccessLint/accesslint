import { defineElementRule } from "../define-rule";
import { isValidLangTag, hasVisibleLangText } from "./constants";

export const validLang = defineElementRule({
  id: "readable/valid-lang",
  actRuleIds: ["de46e4"],
  wcag: ["3.1.2"],
  level: "AA",
  fixability: "mechanical",
  description: "The lang attribute must have a valid value on all elements.",
  guidance:
    "When content in a different language appears within a page (e.g., a French quote in an English document), wrap it with a lang attribute to ensure correct pronunciation. The lang value must be a valid BCP 47 tag. Common codes: en, es, fr, de, zh, ja, pt, ar, ru.",
  applicable: (doc) =>
    Array.from(doc.querySelectorAll("[lang]:not([lang=''])")).some(
      (el) => ((el as HTMLElement).innerText?.trim().length ?? 0) > 0,
    ),
  selector: "[lang]",
  check(element, doc) {
    if (element === doc.documentElement) return; // Handled by html-lang-valid

    const rawLang = element.getAttribute("lang");
    if (!rawLang) return;
    const lang = rawLang.trim();
    if (isValidLangTag(lang)) return;

    // Skip elements with no visible text content governed by this lang
    if (!hasVisibleLangText(element)) return;

    // Whitespace-only lang is invalid
    return {
      impact: "serious",
      message: lang ? `Invalid lang attribute value "${lang}".` : "Empty lang attribute value.",
    };
  },
});
