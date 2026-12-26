import { createViolation } from "../define-rule";
import type { Rule, Violation } from "../types";
import { getHtmlSnippet } from "../utils/selector";
import { composedChildren, composedParent, getWindow } from "../utils/dom";
import { isAriaHidden } from "../utils/aria";
import {
  getCachedComputedStyle,
  parseColor,
  parseColorAlpha,
  compositeColors,
  getEffectiveBackgroundColor,
  getLuminance,
  getContrastRatio,
  isLargeText,
  mayBeOverImage,
  parseGradientStops,
  parseTextShadow,
  hasPseudoElementBackground,
  rgbToHex,
  getContrastWithShadow,
  getAccumulatedOpacity,
  supportsPseudoElementStyles,
} from "../utils/color";
import type { OpacityGroup, TextShadow } from "../utils/color";
import {
  NON_TEXT_TAGS,
  isHiddenByStyle,
  isDisabledFormElement,
  isLabelForDisabledControl,
  isInsideNativeSelect,
  hasOnlyNonTextCharacters,
  isInAriaDisabledGroup,
} from "../utils/visibility";
import { hasUnreliableVisualEffects } from "../utils/filters";

type RGB = [number, number, number];

interface ContrastRule {
  id: string;
  level: "AA" | "AAA";
  wcag: string[];
  actRuleIds: string[];
  description: string;
  guidance: string;
}

const MINIMUM_CONTRAST = {
  AA: { normal: 4.5, large: 3 },
  AAA: { normal: 7, large: 4.5 },
};

interface TextPaint {
  color: RGB;
  alpha: number;
  large: boolean;
  groups: OpacityGroup[];
  shadows: TextShadow[] | null;
}

interface ContrastTarget {
  element: Element;
  rule: ContrastRule;
  threshold: number;
}

interface BackgroundLayer {
  color: RGB;
  alpha: number;
}

interface GradientBackground {
  bgImage: string;
  /** Opaque color painted behind the gradient, for translucent stops. */
  behind: RGB;
  /** Translucent layers painted over the gradient, innermost first. */
  overlays: BackgroundLayer[];
}

/** Resolve the opaque color painted behind a gradient element. */
function colorBehindGradient(gradientEl: Element): RGB {
  const parent = composedParent(gradientEl);
  const base = (parent && getEffectiveBackgroundColor(parent)) || [255, 255, 255];
  const bg = getCachedComputedStyle(gradientEl).backgroundColor;
  const own = parseColor(bg);
  if (!own) return base;
  const alpha = parseColorAlpha(bg);
  if (alpha <= 0) return base;
  return alpha >= 1 ? own : compositeColors(own, base, alpha);
}

/**
 * Find the nearest ancestor (or self) with a CSS gradient background, along
 * with any translucent background layers between it and the text.
 */
function findAncestorGradient(el: Element): GradientBackground | null {
  const overlays: BackgroundLayer[] = [];
  for (let current: Element | null = el; current; current = composedParent(current)) {
    const style = getCachedComputedStyle(current);
    const bgImage = style.backgroundImage;
    if (bgImage && bgImage !== "none" && bgImage !== "initial") {
      if (!bgImage.includes("gradient(")) return null;
      return { bgImage, behind: colorBehindGradient(current), overlays };
    }
    const bg = style.backgroundColor;
    if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)" || bg === "rgba(0 0 0 / 0)") {
      continue;
    }
    const alpha = parseColorAlpha(bg);
    // Nearly transparent — keep looking
    if (alpha < 0.01) continue;
    const color = parseColor(bg);
    if (!color) return null;
    // Opaque background found — no gradient shows through
    if (alpha >= 1) return null;
    // Translucent layer — the gradient still shows through it
    overlays.push({ color, alpha });
  }
  return null;
}

/** Paint the translucent layers (innermost first) over a gradient stop. */
function applyOverlays(stop: RGB, overlays: BackgroundLayer[]): RGB {
  let result = stop;
  for (let i = overlays.length - 1; i >= 0; i--) {
    result = compositeColors(overlays[i].color, result, overlays[i].alpha);
  }
  return result;
}

function compositeText({ color, alpha, groups, shadows }: TextPaint, background: RGB, stop?: RGB) {
  // Composite semi-transparent foreground over background
  let foreground = color;
  if (alpha < 1) foreground = compositeColors(color, background, alpha);

  // Factor in element opacity: composite effective fg over bg at given opacity
  for (const { parent, opacity } of groups) {
    let backdrop: RGB | null = parent ? getEffectiveBackgroundColor(parent) : [255, 255, 255];
    if (!backdrop && parent && stop) {
      const gradient = findAncestorGradient(parent);
      if (gradient) backdrop = applyOverlays(stop, gradient.overlays);
    }
    if (!backdrop) return;
    foreground = compositeColors(foreground, backdrop, opacity);
    background = compositeColors(background, backdrop, opacity);
    if (shadows)
      shadows = shadows.map((shadow) => ({
        ...shadow,
        color: compositeColors(shadow.color, backdrop, opacity),
      }));
  }
  return { foreground, background, shadows };
}

function contrastViolation(
  { element, rule, threshold }: ContrastTarget,
  foreground: RGB,
  background: RGB | "gradient",
  ratio: number,
): Violation {
  const roundedRatio = Math.round(ratio * 100) / 100;
  const foregroundHex = rgbToHex(foreground);
  const enhanced = rule.level === "AAA" ? " enhanced" : "";
  let backgroundDescription: string;
  let suggestion: string;
  if (background === "gradient") {
    backgroundDescription = "gradient";
    suggestion = `Change the text color or gradient background so the contrast ratio meets ${threshold}:1. The current foreground is ${foregroundHex}.`;
  } else {
    const backgroundHex = rgbToHex(background);
    backgroundDescription = `${backgroundHex} rgb(${background.join(", ")})`;
    suggestion = `Change the text color or background color so the contrast ratio meets ${threshold}:1. Current foreground is ${foregroundHex}, background is ${backgroundHex}.`;
  }

  const violation = createViolation(rule.id, element, {
    element,
    impact: "serious",
    message: `Insufficient${enhanced} color contrast ratio of ${roundedRatio}:1 (required ${threshold}:1).`,
    context: `foreground: ${foregroundHex} rgb(${foreground.join(", ")}), background: ${backgroundDescription}, ratio: ${roundedRatio}:1, required: ${threshold}:1`,
    fix: { type: "suggest", suggestion },
  });
  if (element.matches("input, textarea, select")) {
    const field = element.cloneNode(false) as Element;
    field.removeAttribute("value");
    violation.html = getHtmlSnippet(field);
  }
  return violation;
}

/** Check gradient background contrast and return a violation if insufficient. */
function checkGradientContrast(target: ContrastTarget, paint: TextPaint): Violation | undefined {
  // Gradient + text-shadow is too complex — skip
  if (paint.shadows) return;
  const gradient = findAncestorGradient(target.element);
  if (!gradient) return;
  const stops = parseGradientStops(gradient.bgImage, gradient.behind);
  if (!stops.length) return;

  // Use the gradient stop that gives the BEST contrast with fg.
  // ACT rule afw4f7: if the highest possible contrast of any text
  // character meets the threshold, the element passes. Only flag
  // when even the best stop fails.
  let bestRatio = 0;
  let bestForeground: RGB | undefined;
  for (const stop of stops) {
    const colors = compositeText(paint, applyOverlays(stop, gradient.overlays), stop);
    if (!colors) return;
    const { foreground, background } = colors;
    const ratio = getContrastRatio(getLuminance(...foreground), getLuminance(...background));
    if (ratio >= target.threshold) return;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestForeground = foreground;
    }
  }
  if (bestForeground) return contrastViolation(target, bestForeground, "gradient", bestRatio);
}

const NON_TEXT_INPUTS = new Set(["hidden", "checkbox", "radio", "range", "color", "image", "file"]);

function* contrastTargets(
  body: Element,
  includeShadowDom: boolean,
): Generator<Element | undefined> {
  const pending: { children: ArrayLike<Node>; index: number; assignedOnly: boolean }[] = [
    { children: [body], index: 0, assignedOnly: false },
  ];
  let visited = 0;
  while (pending.length) {
    const frame = pending[pending.length - 1];
    if (frame.index >= frame.children.length) {
      pending.pop();
      continue;
    }
    if (++visited % 16 === 0) yield;
    const node = frame.children[frame.index++];
    if (frame.assignedOnly && !(node as Element | Text).assignedSlot) continue;
    if (node.nodeType === Node.TEXT_NODE) {
      // Skip non-text characters (symbols, punctuation, math operators)
      if (!node.textContent || hasOnlyNonTextCharacters(node.textContent)) continue;
      const parent = composedParent(node as Text);
      if (parent) yield parent;
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as Element;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (!NON_TEXT_INPUTS.has(el.type)) yield el;
      continue;
    }
    if (el instanceof HTMLSelectElement) {
      for (const option of el.selectedOptions) {
        if (++visited % 16 === 0) yield;
        if ((option.getAttribute("label") || option.text).trim()) {
          yield el;
          break;
        }
      }
      continue;
    }
    const children = includeShadowDom ? composedChildren(el) : el.childNodes;
    if (children.length) {
      pending.push({ children, index: 0, assignedOnly: !includeShadowDom && !!el.shadowRoot });
    }
  }
}

function shouldCheckText(el: Element, doc: Document): boolean {
  if (NON_TEXT_TAGS.has(el.tagName)) return false;
  if (el.namespaceURI === "http://www.w3.org/2000/svg" && el.closest("title, desc, metadata"))
    return false;

  // Skip <body> and <html> text nodes
  if (el.tagName === "BODY" || el.tagName === "HTML") return false;

  // Skip elements inside native <select> — browser-controlled rendering
  if (el.tagName !== "SELECT" && isInsideNativeSelect(el)) return false;
  if (isDisabledFormElement(el) || isLabelForDisabledControl(el, doc)) return false;
  // Skip elements inside aria-disabled containers
  if (isInAriaDisabledGroup(el)) return false;
  return !isHiddenByStyle(el);
}

function getTextPaint(el: Element): TextPaint | undefined {
  let style = getCachedComputedStyle(el);
  let placeholderOpacity = 1;
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && !el.value.trim()) {
    const defaultCaption =
      (el.type === "submit" || el.type === "reset") && !el.hasAttribute("value");
    if (!defaultCaption) {
      if (
        !el.placeholder.trim() ||
        !supportsPseudoElementStyles() ||
        !el.matches(":placeholder-shown")
      )
        return;
      const placeholder = getWindow(el)?.getComputedStyle(el, "::placeholder");
      if (!placeholder) return;
      style = placeholder;
      placeholderOpacity = parseFloat(style.opacity);
    }
  }

  // Skip transparent/zero-opacity text
  if (parseFloat(style.opacity) === 0) return;

  const groups: OpacityGroup[] = [];
  // Skip effectively invisible elements
  if (getAccumulatedOpacity(el, groups) === 0) return;

  // Parse text-shadow for three-way contrast computation
  const textShadow = style.textShadow;
  let shadows: TextShadow[] | null = null;
  if (textShadow && textShadow !== "none" && textShadow !== "initial") {
    shadows = parseTextShadow(textShadow);
    if (!shadows) return; // unparseable → skip (conservative)
    if (!shadows.length) shadows = null;
  }

  // Bail out on visual effects that make contrast unreliable
  if (hasUnreliableVisualEffects(el)) return;

  // Skip elements where a pseudo-element provides a visual background
  if (hasPseudoElementBackground(el)) return;

  const color = parseColor(style.color);
  if (!color) return;

  // Extract foreground alpha
  const alpha = parseColorAlpha(style.color) * placeholderOpacity;
  if (alpha === 0) return;

  // Skip text that may be visually overlaid on an image/video element
  if (mayBeOverImage(el)) return;

  return { color, alpha, groups, shadows, large: isLargeText(style) };
}

function checkContrast(element: Element, rule: ContrastRule): Violation | undefined {
  const paint = getTextPaint(element);
  if (!paint) return;
  const minimum = MINIMUM_CONTRAST[rule.level];
  const threshold = paint.large ? minimum.large : minimum.normal;
  const target = { element, rule, threshold };

  // If no solid background found, check ancestor chain for gradient backgrounds
  const localBackground = getEffectiveBackgroundColor(element);
  if (!localBackground) return checkGradientContrast(target, paint);

  const colors = compositeText(paint, localBackground);
  if (!colors) return;
  const { foreground, background, shadows } = colors;
  if (
    !shadows &&
    foreground.every((channel, index) => channel === background[index]) &&
    isAriaHidden(element)
  )
    return;

  const ratio = shadows
    ? getContrastWithShadow(foreground, background, shadows)
    : getContrastRatio(getLuminance(...foreground), getLuminance(...background));

  if (ratio < threshold) return contrastViolation(target, foreground, background, ratio);
}

export type ResumeContrast = (deadline: number) => Violation[] | undefined;
type StartContrast = (...args: Parameters<Rule["run"]>) => ResumeContrast;
export const contrastChecks = new WeakMap<Rule["run"], StartContrast>();

export function defineContrastRule(rule: ContrastRule): Rule {
  const start: StartContrast = (doc, options) => {
    const targets = doc.body && contrastTargets(doc.body, options?.includeShadowDom ?? true);
    const checked = new Set<Element>();
    const violations: Violation[] = [];
    return (deadline) => {
      if (!targets) return violations;
      do {
        const { done, value: element } = targets.next();
        if (done) return violations;
        if (element && !checked.has(element)) {
          checked.add(element);
          if (shouldCheckText(element, doc)) {
            const violation = checkContrast(element, rule);
            if (violation) violations.push(violation);
          }
        }
      } while (deadline === Infinity || performance.now() < deadline);
    };
  };
  const run: Rule["run"] = (doc, options) => start(doc, options)(Infinity)!;
  contrastChecks.set(run, start);
  return {
    ...rule,
    category: "distinguishable",
    fixability: "visual",
    browserHint:
      "Violation context includes computed colors and ratio. After changing colors, use JavaScript to read getComputedStyle() on the element and recalculate the contrast ratio. Screenshot the element to verify the fix looks correct in context.",
    applicable: (doc) => ((doc.body as HTMLElement | null)?.innerText?.trim().length ?? 0) > 0,
    run,
  };
}
