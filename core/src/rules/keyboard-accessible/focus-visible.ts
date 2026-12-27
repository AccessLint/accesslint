import type { Rule } from "../types";
import { checkElements, resumable } from "../define-rule";
import { FOCUSABLE_SELECTOR } from "../utils/aria";
import { getCachedComputedStyle } from "../utils/color";
import { isTabStop } from "../utils/tab-order";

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

function* activeStyleRules(doc: Document, rules: CSSRuleList): Generator<CSSStyleRule> {
  const view = doc.defaultView;
  for (const rule of rules) {
    if (rule.type === CSSRule.STYLE_RULE) {
      yield rule as CSSStyleRule;
    } else if (rule.type === CSSRule.MEDIA_RULE) {
      const media = rule as CSSMediaRule;
      if (view?.matchMedia?.(media.conditionText).matches)
        yield* activeStyleRules(doc, media.cssRules);
    } else if (rule.type === CSSRule.SUPPORTS_RULE) {
      const supports = rule as CSSSupportsRule;
      if (view?.CSS?.supports?.(supports.conditionText))
        yield* activeStyleRules(doc, supports.cssRules);
    }
  }
}

function indicatorRule(selector: string, declarations: string): IndicatorRule {
  const focus = /:focus(?:-visible|-within)?(?![\w-])/gi;
  const simple = selector.replace(/:where\([^()]*\)/gi, "").replace(/\[[^\]]*\]/g, ".attr");
  return {
    resting: selector.replace(focus, ":not(*)"),
    focused: selector.replace(focus, ":scope"),
    declarations,
    ids: simple.match(/#/g)?.length ?? 0,
    classes: simple.match(/[.:]/g)?.length ?? 0,
    tags: simple.match(/(?:^|[\s>+~])[\w-]+/g)?.length ?? 0,
  };
}

function indicatorRules(doc: Document): IndicatorRule[] {
  const rules: IndicatorRule[] = [];
  const view = doc.defaultView;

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
    for (const { selectorText, style } of activeStyleRules(doc, list)) {
      const declarations = style.cssText;
      if (!/outline|border|box-shadow|color|background|text-decoration/i.test(declarations))
        continue;
      for (const selector of selectorText.split(listSeparator)) {
        rules.push(indicatorRule(selector, declarations));
      }
    }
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

function hasVisibleEdgeChange(
  el: HTMLElement,
  before: CSSStyleDeclaration,
  after: CSSStyleDeclaration,
): boolean {
  const edges = ["outline", "border-top", "border-bottom", "border-left", "border-right"];
  return edges.some((edge) => {
    const style =
      after.getPropertyValue(edge + "-style") ||
      getCachedComputedStyle(el).getPropertyValue(edge + "-style");
    if (!style || style === "none" || style === "hidden") return false;
    if (after.getPropertyValue(edge + "-width") === "0px") return false;
    if (transparent.test(after.getPropertyValue(edge + "-color"))) return false;

    return ["style", "width", "color"].some((part) => {
      const property = edge + "-" + part;
      return before.getPropertyValue(property) !== after.getPropertyValue(property);
    });
  });
}

function hasFocusIndicator(el: HTMLElement, rules: IndicatorRule[]): boolean {
  const resting: string[] = [];
  const focused: string[] = [];
  for (const rule of rules) {
    try {
      const matchesResting = el.matches(rule.resting);
      if (matchesResting) resting.push(rule.declarations);
      const matchesFocused =
        rule.resting === rule.focused ? matchesResting : el.matches(rule.focused);
      if (matchesFocused) focused.push(rule.declarations);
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

  if (hasVisibleEdgeChange(el, before, after)) return true;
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
  run: resumable(function* (doc, shouldPause, options) {
    let rules: IndicatorRule[] | undefined;
    return yield* checkElements(doc, focusVisible.id, shouldPause, options, {
      selector: FOCUSABLE_SELECTOR,
      check(el) {
        if (!(el instanceof HTMLElement)) return;

        // Check inline styles that explicitly remove focus indicators
        const hasOutlineNone = el.style.outlineStyle === "none" || el.style.outlineWidth === "0px";
        if (!hasOutlineNone || !isTabStop(el)) return;

        // Check if there's a compensating border or box-shadow
        rules ??= indicatorRules(doc);
        if (hasFocusIndicator(el, rules)) return;

        return {
          impact: "serious",
          message: "Focusable element has outline removed without a visible focus alternative.",
        };
      },
    });
  }),
};
