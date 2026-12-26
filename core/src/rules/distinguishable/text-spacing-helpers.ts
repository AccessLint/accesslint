import { defineElementRule } from "../define-rule";
import type { Rule } from "../types";
import { getCachedComputedStyle } from "../utils/color";

/**
 * Parsed result from an !important inline style property.
 */
interface ImportantResult {
  /** Value in em or unitless ratio (directly comparable to threshold) */
  em: number | null;
  /** Raw px value (needs per-text-element font-size conversion) */
  px: number | null;
}

const PIXELS_PER_UNIT: Record<string, number> = {
  px: 1,
  pt: 4 / 3,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  in: 96,
};

/** Escape a string for safe use inside a RegExp pattern. */
function escapeRegExp(s: string): string {
  return s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
}

function importantDeclaration(el: Element, declaration: RegExp): string | undefined {
  const style = el.getAttribute("style")?.replace(/\/\*[\s\S]*?\*\//g, " ");
  if (!style) return;

  // Match all occurrences of  property: value !important  (last one wins)
  let value: string | undefined;
  for (const match of style.matchAll(declaration)) {
    value = match[1].trim();
  }
  return value;
}

/**
 * Parse the *last* CSS property value with !important from an inline style.
 *
 * Returns em/unitless values directly, and px values separately so callers
 * can convert using the affected text element's computed font-size.
 */
function getImportantValue(el: Element, declaration: RegExp): ImportantResult | null {
  const raw = importantDeclaration(el, declaration);
  if (!raw) return null;

  // inherit / unset — these defer to the parent's value and do NOT restrict
  // user overrides, so they should not be flagged.
  if (/^(inherit|unset|revert)$/i.test(raw)) return null;

  // normal / initial — effectively zero spacing (below any positive threshold)
  if (/^(normal|initial)$/i.test(raw)) return { em: 0, px: null };

  // em units — directly comparable
  const emMatch = raw.match(/^(-?[\d.]+)\s*em$/i);
  if (emMatch) return { em: parseFloat(emMatch[1]), px: null };

  // Unitless number (used for line-height)
  const unitless = raw.match(/^(-?[\d.]+)$/);
  if (unitless) return { em: parseFloat(unitless[1]), px: null };

  // Percentage (used for line-height) — convert to ratio (120% → 1.2)
  const pctMatch = raw.match(/^(-?[\d.]+)\s*%$/);
  if (pctMatch) return { em: parseFloat(pctMatch[1]) / 100, px: null };

  // Absolute units (px, pt, cm, mm, in) — return as px for caller to convert
  const pxMatch = raw.match(/^(-?[\d.]+)\s*(px|pt|cm|mm|in)$/i);
  if (pxMatch) {
    const value = parseFloat(pxMatch[1]);
    const unit = pxMatch[2].toLowerCase();
    return { em: null, px: value * PIXELS_PER_UNIT[unit] };
  }

  return null;
}

function overridesSpacing(el: Element, property: string): boolean {
  const value = (el as HTMLElement).style?.getPropertyValue(property);
  if (value) return !/^(inherit|unset|revert|revert-layer)$/i.test(value);

  const parent = el.parentElement;
  if (!parent || !el.ownerDocument.defaultView) return false;
  if (typeof el.computedStyleMap === "function") {
    return (
      el.computedStyleMap().get(property)?.toString() !==
      parent.computedStyleMap().get(property)?.toString()
    );
  }
  return (
    property !== "line-height" &&
    getCachedComputedStyle(el).getPropertyValue(property) !==
      getCachedComputedStyle(parent).getPropertyValue(property)
  );
}

/**
 * Check if any text descendant of `el` (affected by the inherited property)
 * has the px spacing value below the threshold relative to its own computed font-size.
 */
function anyTextViolatesPx(
  el: Element,
  property: string,
  pxValue: number,
  threshold: number,
): boolean {
  function walk(node: Element): boolean {
    // If child overrides with its own !important, its text is NOT affected
    if (node !== el && overridesSpacing(node, property)) return false;

    // Check direct text nodes
    if (hasDirectText(node)) {
      const fontSize = parseFloat(getCachedComputedStyle(node).fontSize);
      if (fontSize > 0 && pxValue / fontSize < threshold) return true;
    }

    // Recurse into child elements
    for (const child of node.children) {
      if (walk(child)) return true;
    }
    return false;
  }
  return walk(el);
}

/** Check if element has direct text node children (non-whitespace). */
function hasDirectText(el: Element): boolean {
  for (const child of el.childNodes) {
    if (child.nodeType === 3 /* TEXT_NODE */ && child.textContent?.trim()) {
      return true; // found text at this level, no need to check more text nodes
    }
  }
  return false;
}

/** Check if an element is an HTML element (not SVG/MathML). */
function isHtmlElement(el: Element): boolean {
  return !el.closest("svg") && !el.closest("math");
}

/** Check if an element is positioned offscreen and therefore not visible. */
function isOffscreen(el: Element): boolean {
  const style = el.getAttribute("style");
  if (!style) return false;

  // Check for absolute/fixed positioning with extreme offsets
  if (/position\s*:\s*(absolute|fixed)/i.test(style)) {
    // Negative top/left/right/bottom with large values
    const topMatch = style.match(/top\s*:\s*(-[\d.]+)(em|px|%)/i);
    if (topMatch && parseFloat(topMatch[1]) < -100) return true;
    const leftMatch = style.match(/left\s*:\s*(-[\d.]+)(em|px|%)/i);
    if (leftMatch && parseFloat(leftMatch[1]) < -100) return true;
  }

  return false;
}

/**
 * Check if an element has visible descendant text that is NOT overridden by
 * a descendant's own !important declaration for the same property.
 */
function hasAffectedText(el: Element, property: string): boolean {
  // Direct text nodes are always affected
  if (hasDirectText(el)) return true;

  // Check child elements recursively
  for (const child of el.children) {
    // If child overrides with its own !important, its text is NOT affected
    if (overridesSpacing(child, property)) continue;

    // Otherwise, recursively check if child has affected text
    if (hasAffectedText(child, property)) return true;
  }

  return false;
}

function isSingleLine(el: Element): boolean {
  // Line-height is only relevant when text wraps vertically
  if (hasHorizontalOnlyScroll(el)) return true;
  // Line-height only matters for multi-line text — skip single-line elements.
  // DOM-only runtimes report scrollHeight === 0 (no layout engine), so this
  // guard is effectively a no-op there; it activates only in real browsers.
  if (el instanceof HTMLElement && el.scrollHeight > 0) {
    const lineHeight = parseFloat(getCachedComputedStyle(el).lineHeight);
    return lineHeight > 0 && el.scrollHeight <= lineHeight * 1.5;
  }

  return false;
}

interface TextSpacingRule {
  property: "letter-spacing" | "word-spacing" | "line-height";
  threshold: number;
  actRuleIds: string[];
  description: string;
  guidance: string;
}

/**
 * Shared logic for letter-spacing and word-spacing rules.
 */
export function defineTextSpacingRule({ property, threshold, ...metadata }: TextSpacingRule): Rule {
  const declaration = new RegExp(
    `(?:^|;)\\s*${escapeRegExp(property)}\\s*:\\s*([^;!]+)\\s*!\\s*important`,
    "gi",
  );
  const isLineHeight = property === "line-height";
  const label = isLineHeight ? "Line height" : property;
  const unit = isLineHeight ? "" : "em";
  return defineElementRule({
    id: `distinguishable/${property}`,
    wcag: ["1.4.12"],
    level: "AA",
    fixability: "mechanical",
    ...metadata,
    applicable: (doc) =>
      Array.from(doc.querySelectorAll("[style]")).some(
        (el) => importantDeclaration(el, declaration) && el.textContent?.trim(),
      ),
    selector: "[style]",
    check(el) {
      if (!isHtmlElement(el) || isOffscreen(el)) return;
      const spacing = getImportantValue(el, declaration);
      if (!spacing) return;

      let displayValue: string;
      if (spacing.em !== null) {
        if (Number.isNaN(spacing.em) || spacing.em >= threshold) return;
        if (!hasAffectedText(el, property)) return;
        displayValue = `${spacing.em}${unit}`;
      } else {
        // For px values, check each affected text node using its own computed font-size
        if (spacing.px === null || !anyTextViolatesPx(el, property, spacing.px, threshold)) return;
        displayValue = `${spacing.px}px`;
      }

      if (isLineHeight && isSingleLine(el)) return;

      return {
        impact: "serious",
        message: `${label} ${displayValue} with !important is below the ${threshold}${unit} minimum.`,
      };
    },
  });
}

/**
 * Check if the element's text doesn't wrap vertically because it's inside
 * a horizontal-only scroll container with wide content.
 */
function hasHorizontalOnlyScroll(el: Element): boolean {
  let current: Element | null = el;

  while (current) {
    const style = getCachedComputedStyle(current);

    const overflowX = style.overflowX;
    const overflowY = style.overflowY;
    // Found a horizontal scroll container
    if (
      (overflowX === "scroll" || overflowX === "auto") &&
      overflowY !== "scroll" &&
      overflowY !== "auto"
    ) {
      // Check if this element prevents wrapping via width or white-space
      const text = el.ownerDocument.createRange();
      if (typeof text.getClientRects === "function") {
        text.selectNodeContents(el);
        return text.getClientRects().length === 1;
      }
      const whiteSpace = getCachedComputedStyle(el).whiteSpace;
      return whiteSpace === "nowrap" || whiteSpace === "pre";
    }

    current = current.parentElement;
  }
  return false;
}
