import { defineElementRule } from "../define-rule";
import { getCachedComputedStyle } from "../utils/color";

function fontSize(el: HTMLElement) {
  const size = getCachedComputedStyle(el).fontSize || el.style.fontSize;
  return /^(\d*\.?\d+)(px|em|rem|pt|%)$/i.exec(size);
}

function isLargerThanFollowingText(p: HTMLParagraphElement): boolean {
  const next = p.nextElementSibling;
  if (!(next instanceof HTMLElement)) return false;
  const candidate = fontSize(p);
  const body = fontSize(next);
  return (
    !!candidate && !!body && candidate[2] === body[2] && Number(candidate[1]) > Number(body[1])
  );
}

function hasHeadingStyle(paragraph: HTMLParagraphElement): boolean {
  // Check for inline styles suggesting heading use
  const weight = paragraph.style.fontWeight;
  const isBold = weight === "bold" || Number(weight) >= 600;
  if (!isBold) return false;

  // Check for classes suggesting heading — require word-boundary matches
  // to avoid false positives on "subtitle", "content-header-wrapper", etc.
  const hasHeadingClass = /\bh[1-6]\b|\bheading\b/.test(paragraph.className.toLowerCase());

  // Require strong evidence: bold+large inline style, or bold+heading class
  if (hasHeadingClass) return true;
  return Boolean(paragraph.style.fontSize) && isLargerThanFollowingText(paragraph);
}

export const pAsHeading = defineElementRule({
  id: "navigable/p-as-heading",
  wcag: ["1.3.1"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  browserHint:
    "Screenshot the page to verify the paragraph visually functions as a heading and choose the correct heading level.",
  description: "Paragraphs should not be styled to look like headings.",
  guidance:
    "When paragraphs are styled with bold, large fonts to look like headings, screen reader users miss the semantic structure. Use proper heading elements (h1-h6) instead of styled paragraphs. If you need specific styling, apply CSS to the heading elements while maintaining proper heading hierarchy.",
  selector: "p",
  check(paragraph) {
    // Check for very short text that might be a heading
    const text = paragraph.textContent?.trim();
    if (!text || text.length >= 50 || /[.!?,;:]$/.test(text)) return;

    // Check if there's substantial content following this paragraph
    const next = paragraph.nextElementSibling;
    if (!next || !["P", "DIV", "UL"].includes(next.tagName)) return;
    if (!hasHeadingStyle(paragraph)) return;

    return {
      impact: "serious",
      message: "Paragraph appears to be styled as a heading. Use an h1-h6 element instead.",
      fix: {
        type: "suggest",
        suggestion:
          "Replace the <p> element with the appropriate heading level (h1-h6) based on the document outline. Preserve the text content and move any inline styles to a CSS class on the new heading element.",
      },
    };
  },
});
