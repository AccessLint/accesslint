import { defineElementRule } from "../define-rule";
import { isHiddenForAria } from "../utils/aria";

/**
 * Checks if alt text duplicates adjacent link or button text.
 * Maps to axe-core's image-redundant-alt rule.
 */
export const imageRedundantAlt = defineElementRule({
  id: "text-alternatives/image-redundant-alt",
  wcag: ["1.1.1"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  description:
    "Image alt text should not duplicate adjacent link or button text. When alt text repeats surrounding text, screen reader users hear the same information twice.",
  guidance:
    "When an image is inside a link or button that also has text, make the alt text complementary rather than identical. If the image is purely decorative in that context, use alt='' to avoid repetition.",
  selector: "img[alt]",
  check(img) {
    const originalAlt = img.getAttribute("alt");
    const alt = originalAlt?.trim().toLowerCase();
    if (!alt) return;

    // Check if alt duplicates surrounding link/button text
    const parentInteractive = img.closest("a, button");
    if (!parentInteractive || parentInteractive.textContent?.trim().toLowerCase() !== alt) return;

    if (isHiddenForAria(img)) return;
    const parentTag = parentInteractive.tagName.toLowerCase();
    const href = parentInteractive.getAttribute("href");
    return {
      impact: "minor",
      message: `Alt text "${originalAlt}" duplicates surrounding ${parentTag} text.`,
      context: `Duplicated text: "${originalAlt}", parent element: <${parentTag}>${href ? ` href="${href}"` : ""}`,
      fix: {
        type: "suggest",
        suggestion:
          'Set alt="" if the image is decorative in this context, or provide complementary alt text that adds information the visible text does not convey',
      },
    };
  },
});
