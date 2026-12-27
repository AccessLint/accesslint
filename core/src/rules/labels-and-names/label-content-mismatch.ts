import type { Rule } from "../types";
import { checkElements, resumable } from "../define-rule";
import { getAccessibleName, isAriaHidden, isComputedHidden, getVisibleText } from "../utils/aria";
import { findExplicitLabel } from "../utils/labels";

// ACT rule 2ee8b8's label-in-name algorithm: case fold, apply compatibility
// normalization, then replace every character that is not a letter or a digit
// with a space. Punctuation therefore never decides a match — a theme that
// appends ", " to every card's aria-label reads as the title it already is.
// (The algorithm specifies NFKD; NFKC folds the same compatibility variants
// without splitting accented letters into a base and a floating mark, which
// the replace step below would turn into a word break.)
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
}

/** Quote strings as the page reads them, not as the markup happens to indent. */
function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function visibleTextMatches(accessibleName: string, visibleText: string): boolean {
  const normAccessible = normalizeText(accessibleName);
  const normVisible = normalizeText(visibleText);

  if (!normAccessible || !normVisible) return true;

  // Per WCAG 2.5.3, the visible label text should be included in the accessible name.
  // Check if accessible name contains the visible text (primary check).
  // Also accept: visible text contains the accessible name (e.g. button
  // shows "Submit Order" but aria-label is "Submit").
  // Accept if most significant words of the visible text appear in the
  // accessible name.  This handles cases like "Parks By State" (aria-label)
  // vs "By State..." (visible text after icons/prefixes are stripped).
  // A control whose visible text is a single significant word beside
  // decorative glyphs passes on that word alone, as in
  // `<a aria-label="Deploy on Vercel"><span>\u25b2</span><span>Deploy</span></a>`.
  return ` ${normAccessible} `.includes(` ${normVisible} `);
}

/**
 * The text inside `el` that reads as its label, when the control holds more
 * than a label. A card link wraps a title heading alongside an author, a date,
 * and category tags: the title is what a voice-control user speaks, and it is
 * the only part the accessible name has to carry. Comparing against the whole
 * flattened card instead makes the verdict turn on how many tags that card
 * happens to have, so ten cards built from one template disagree.
 */
function getLabelHeadingText(el: Element): string {
  const heading = el.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]');
  if (!heading || isAriaHidden(heading)) return "";
  return getVisibleText(heading);
}

function mismatch(accessibleName: string, visibleText: string, source: "text" | "label") {
  const suggestion =
    source === "text"
      ? "Update aria-label to include the visible text content so voice control users can activate this element by speaking its label"
      : "Update aria-label to include the visible label text so voice control users can activate this element by speaking its label";
  return {
    impact: "serious" as const,
    message: `Accessible name "${collapseWhitespace(accessibleName)}" does not contain visible ${source} "${collapseWhitespace(visibleText)}".`,
    fix: { type: "suggest" as const, suggestion },
  };
}

function checkControlText(el: Element) {
  if (isComputedHidden(el)) return;

  // Only check if there's an explicit aria-label or aria-labelledby
  // that might differ from the visible text
  if (!el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby")) return;

  const accessibleName = getAccessibleName(el);
  if (!accessibleName) return; // No name - different violation

  // Get visible text (excludes SVG icons, aria-hidden, role=img)
  const visibleText = el instanceof HTMLInputElement ? el.value || "" : getVisibleText(el);
  const trimmedVisible = visibleText.trim();
  if (!trimmedVisible) return; // No visible text to compare
  // Skip very short visible text (1-2 chars) — likely icons/symbols (×, ✓, ☰)
  if (trimmedVisible.length <= 2) return;
  if (visibleTextMatches(accessibleName, visibleText)) return;

  // A control that holds a heading passes on the heading alone, so the
  // metadata printed next to it cannot swing the verdict.
  const headingText = getLabelHeadingText(el).trim();
  if (headingText && visibleTextMatches(accessibleName, headingText)) return;

  return mismatch(accessibleName, visibleText, "text");
}

function checkFieldLabel(el: Element) {
  if (isComputedHidden(el)) return;
  if (el instanceof HTMLInputElement && ["hidden", "submit", "button", "image"].includes(el.type))
    return;

  // Check for aria-label overriding visible label
  if (!el.hasAttribute("aria-label")) return;
  const accessibleName = getAccessibleName(el);
  if (!accessibleName) return;

  // Find visible label text
  const label = findExplicitLabel(el);
  if (!label) return;
  const visibleLabel = getVisibleText(label);
  if (!visibleLabel.trim() || visibleTextMatches(accessibleName, visibleLabel)) return;

  return mismatch(accessibleName, visibleLabel, "label");
}

export const labelContentMismatch: Rule = {
  id: "labels-and-names/label-content-mismatch",
  category: "labels-and-names",
  actRuleIds: ["2ee8b8"],
  wcag: ["2.5.3"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  browserHint:
    "Screenshot the control to see its visible label, then ensure aria-label starts with that visible text.",
  description:
    "Interactive elements with visible text must have accessible names that contain that text.",
  guidance:
    "For voice control users who activate controls by speaking their visible label, the accessible name must include the visible text. If aria-label is 'Submit form' but the button shows 'Send', voice users saying 'click Send' won't activate it. Ensure aria-label/aria-labelledby contains or matches the visible text.",
  run: resumable(function* (doc, shouldPause, options) {
    // Check buttons
    const controls = yield* checkElements(doc, labelContentMismatch.id, shouldPause, options, {
      selector: 'button, [role="button"], a[href], input[type="submit"], input[type="button"]',
      check: checkControlText,
    });

    // Check labeled form fields
    const fields = yield* checkElements(doc, labelContentMismatch.id, shouldPause, options, {
      selector: "input, select, textarea",
      check: checkFieldLabel,
    });
    return controls.concat(fields);
  }),
};
