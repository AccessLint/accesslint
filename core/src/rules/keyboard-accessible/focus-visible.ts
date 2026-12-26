import type { Rule } from "../types";
import { getSelector, getHtmlSnippet } from "../utils/selector";
import { isAriaHidden, FOCUSABLE_SELECTOR } from "../utils/aria";
import { getCachedComputedStyle } from "../utils/color";

interface IndicatorRule {
  resting: string;
  focused: string;
  declarations: string;
  ids: number;
  classes: number;
  tags: number;
}

const listSeparator = /,(?![^()]*\))/;
const transparent = /\btransparent\b|rgba\([^)]*,\s*0(?:\.0+)?\s*\)/i;

function indicatorRules(doc: Document): IndicatorRule[] {
  const rules: IndicatorRule[] = [];
  const view = doc.defaultView;
  const focus = /:focus(?:-visible|-within)?(?![\w-])/gi;

  function collect(list: CSSRuleList) {
    for (const rule of list) {
      if (rule.type === CSSRule.STYLE_RULE) {
        const { selectorText, style } = rule as CSSStyleRule;
        const declarations = style.cssText;
        if (!/outline|border|box-shadow|color|background|text-decoration/i.test(declarations))
          continue;
        for (const selector of selectorText.split(listSeparator)) {
          const simple = selector.replace(/:where\([^()]*\)/gi, "").replace(/\[[^\]]*\]/g, ".attr");
          rules.push({
            resting: selector.replace(focus, ":not(*)"),
            focused: selector.replace(focus, ":scope"),
            declarations,
            ids: simple.match(/#/g)?.length ?? 0,
            classes: simple.match(/[.:]/g)?.length ?? 0,
            tags: simple.match(/(?:^|[\s>+~])[\w-]+/g)?.length ?? 0,
          });
        }
      } else if (rule.type === CSSRule.MEDIA_RULE) {
        const media = rule as CSSMediaRule;
        if (view?.matchMedia?.(media.conditionText).matches) collect(media.cssRules);
      } else if (rule.type === CSSRule.SUPPORTS_RULE) {
        const supports = rule as CSSSupportsRule;
        if (view?.CSS?.supports?.(supports.conditionText)) collect(supports.cssRules);
      }
    }
  }

  for (const sheet of [...doc.styleSheets, ...(doc.adoptedStyleSheets ?? [])]) {
    if (sheet.disabled) continue;
    const media = sheet.media?.mediaText;
    if (media && !view?.matchMedia?.(media).matches) continue;
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    collect(list);
  }
  if (!rules.some((rule) => rule.resting !== rule.focused)) return [];
  return rules.sort((a, b) => a.ids - b.ids || a.classes - b.classes || a.tags - b.tags);
}

function visibleShadow(value: string): boolean {
  return value.split(listSeparator).some((shadow) => {
    if (transparent.test(shadow)) return false;
    if (/\b(?:var|calc)\(/.test(shadow)) return true;
    const lengths = shadow.match(/-?[\d.]+[a-z]+/gi);
    return lengths?.some((length) => parseFloat(length) !== 0);
  });
}

function hasFocusIndicator(el: HTMLElement, rules: IndicatorRule[]): boolean {
  const resting: string[] = [];
  const focused: string[] = [];
  for (const rule of rules) {
    try {
      const matches = el.matches(rule.resting);
      if (matches) resting.push(rule.declarations);
      if (rule.resting === rule.focused ? matches : el.matches(rule.focused)) {
        focused.push(rule.declarations);
      }
    } catch {
      continue;
    }
  }

  const restingText = [...resting, el.style.cssText].join(";");
  const focusedText = [...focused, el.style.cssText].join(";");
  if (restingText === focusedText) return false;
  const before = el.ownerDocument.createElement("span").style;
  const after = el.ownerDocument.createElement("span").style;
  before.cssText = restingText;
  after.cssText = focusedText;

  for (const edge of ["outline", "border-top", "border-bottom", "border-left", "border-right"]) {
    const style =
      after.getPropertyValue(edge + "-style") ||
      getCachedComputedStyle(el).getPropertyValue(edge + "-style");
    const width = after.getPropertyValue(edge + "-width");
    const color = after.getPropertyValue(edge + "-color");
    if (
      !style ||
      style === "none" ||
      style === "hidden" ||
      width === "0px" ||
      transparent.test(color)
    )
      continue;
    if (
      ["style", "width", "color"].some((part) => {
        const property = edge + "-" + part;
        return before.getPropertyValue(property) !== after.getPropertyValue(property);
      })
    )
      return true;
  }

  if (after.boxShadow !== before.boxShadow && visibleShadow(after.boxShadow)) return true;
  return (
    before.backgroundColor !== after.backgroundColor ||
    before.color !== after.color ||
    before.textDecorationLine !== after.textDecorationLine
  );
}

export const focusVisible: Rule = {
  id: "keyboard-accessible/focus-visible",
  category: "keyboard-accessible",
  actRuleIds: ["oj04fd"],
  wcag: ["2.4.7"],
  level: "AA",
  fixability: "visual",
  browserHint:
    "Tab to the element and screenshot to verify a visible focus indicator appears. Check that the indicator has sufficient contrast against the background.",
  description: "Elements in sequential focus order must have a visible focus indicator.",
  guidance:
    "Keyboard users need to see which element has focus. Do not remove the default focus outline (outline: none) without providing an alternative visible indicator. Use :focus-visible or :focus styles to ensure focus is always perceivable.",
  applicable: (doc) =>
    doc.querySelector(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ) !== null,
  run(doc) {
    const violations = [];
    let rules: IndicatorRule[] | undefined;

    for (const el of doc.querySelectorAll(FOCUSABLE_SELECTOR)) {
      if (isAriaHidden(el)) continue;
      if (!(el instanceof HTMLElement)) continue;

      // Check inline styles that explicitly remove focus indicators
      const hasOutlineNone = el.style.outlineStyle === "none" || el.style.outlineWidth === "0px";

      if (hasOutlineNone) {
        // Check if there's a compensating border or box-shadow
        rules ??= indicatorRules(doc);
        if (!hasFocusIndicator(el, rules)) {
          violations.push({
            ruleId: "keyboard-accessible/focus-visible",
            selector: getSelector(el),
            html: getHtmlSnippet(el),
            impact: "serious" as const,
            message: "Focusable element has outline removed without a visible focus alternative.",
          });
        }
      }
    }

    return violations;
  },
};
