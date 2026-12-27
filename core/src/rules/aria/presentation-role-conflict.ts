import type { Rule } from "../types";
import { checkElements, resumable } from "../define-rule";
import { isHiddenForAria } from "../utils/aria";

// Focusable elements selector
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not(:disabled):not(input[type="hidden"])',
].join(", ");

// Elements that have global ARIA attributes requiring accessible semantics
const GLOBAL_ARIA_ATTRS = [
  "aria-atomic",
  "aria-busy",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-dropeffect",
  "aria-flowto",
  "aria-grabbed",
  "aria-haspopup",
  "aria-keyshortcuts",
  "aria-live",
  "aria-owns",
  "aria-relevant",
];

/**
 * Check an element for attributes/state that conflict with decorative intent.
 */
function getConflictIssues(el: Element): string[] {
  const issues: string[] = [];

  // Check if element is focusable
  if (el.matches(FOCUSABLE_SELECTOR)) {
    issues.push("element is focusable");
  }

  // Check for global ARIA attributes that conflict
  const conflict = GLOBAL_ARIA_ATTRS.find((attr) => el.hasAttribute(attr));
  if (conflict) issues.push(`has ${conflict}`); // Report only first conflicting attr

  // Check for aria-label or aria-labelledby (name establishing)
  if (el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby")) {
    issues.push("has accessible name");
  }

  return issues;
}

const PRESENTATION_SELECTOR = '[role="presentation"], [role="none"]';

export const presentationRoleConflict: Rule = {
  id: "aria/presentation-role-conflict",
  category: "aria",
  actRuleIds: ["46ca7f"],
  applicable: (doc) => doc.querySelector(PRESENTATION_SELECTOR) !== null,
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description:
    "Elements with role='presentation' or role='none' must not be focusable or have global ARIA attributes.",
  guidance:
    "When an element has role='presentation' or role='none', it's marked as decorative and removed from the accessibility tree. However, if the element is focusable or has certain ARIA attributes, the presentation role is ignored and the element remains accessible. This creates confusion. Either remove the presentation role, or remove the focusability/ARIA attributes.",
  run: resumable(function* (doc, shouldPause, options) {
    // Elements with explicit presentation/none role
    const explicit = yield* checkElements(doc, presentationRoleConflict.id, shouldPause, options, {
      selector: PRESENTATION_SELECTOR,
      skipAriaHidden: false,
      check(el) {
        const issues = getConflictIssues(el);
        if (!issues.length || isHiddenForAria(el)) return;

        return {
          impact: "serious",
          message: `Presentation role conflicts with: ${issues.join(", ")}. The role will be ignored.`,
          fix: {
            type: "suggest",
            suggestion:
              "Remove the presentation/none role, or remove the conflicting focusability and ARIA attributes",
          },
        };
      },
    });

    // Elements with implicit presentation role: <img alt="">
    // Per ARIA in HTML, <img alt=""> has implicit role "presentation"
    const implicit = yield* checkElements(doc, presentationRoleConflict.id, shouldPause, options, {
      selector: 'img[alt=""]',
      skipAriaHidden: false,
      check(img) {
        // Skip if already has an explicit role (handled above or not decorative)
        if (img.hasAttribute("role")) return;

        const issues = getConflictIssues(img);
        if (!issues.length || isHiddenForAria(img)) return;

        return {
          impact: "serious",
          message: `Element with implicit presentation role (alt="") conflicts with: ${issues.join(", ")}. The decorative role will be ignored.`,
          fix: {
            type: "suggest",
            suggestion:
              "Remove the conflicting focusability and ARIA attributes, or add descriptive alt text if the image is not decorative",
          },
        };
      },
    });

    return explicit.concat(implicit);
  }),
};
