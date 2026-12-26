import type { Rule, FixSuggestion } from "../types";
import { defineElementRule } from "../define-rule";
import { getAccessibleName, isHiddenForAria, isInShadowDOM } from "../utils/aria";

export function createNameRule(opts: {
  id: string;
  description: string;
  guidance: string;
  selector: string;
  message: string;
  actRuleIds?: string[];
  roleSet?: Set<string>;
  /** Structured fix suggestion for agents and automated tooling */
  fix: FixSuggestion;
  /** Skip elements hidden via computed styles (display:none, visibility:hidden, etc.) */
  checkComputedHidden?: boolean;
  /** Skip elements inside shadow DOM (name resolution can't cross shadow boundaries) */
  checkShadowDOM?: boolean;
  /** CSS selector for native elements handled by other rules (e.g. "input, select, textarea") */
  skipNative?: string;
}): Rule {
  const {
    selector,
    roleSet,
    checkComputedHidden,
    checkShadowDOM,
    skipNative,
    message,
    fix,
    ...metadata
  } = opts;
  return defineElementRule({
    ...metadata,
    wcag: ["4.1.2"],
    level: "A",
    fixability: "contextual",
    selector,
    skipAriaHidden: !checkComputedHidden,
    check(el) {
      if (checkComputedHidden && isHiddenForAria(el)) return;
      if (checkShadowDOM && isInShadowDOM(el)) return;

      // Check if role matches (if roleSet provided)
      if (roleSet) {
        const role = el.getAttribute("role")?.trim().toLowerCase();
        if (!role || !roleSet.has(role)) return;
      }

      // Skip native elements handled by other rules
      if (skipNative && el.matches(skipNative)) return;
      if (getAccessibleName(el)) return;

      return { impact: "serious", message, fix };
    },
  });
}
