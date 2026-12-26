import type { Violation } from "../types";
import { getSelector, getHtmlSnippet } from "../utils/selector";
import { composedChildren, composedParent, getWindow } from "../utils/dom";
import { isAriaHidden } from "../utils/aria";
import {
  getCachedComputedStyle,
  parseColor,
  parseColorAlpha,
  compositeColors,
  compositeStack,
  getBackground,
  getEffectiveBackgroundColor,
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
import type { GradientBackground, OpacityGroup, TextShadow } from "../utils/color";
import {
  NON_TEXT_TAGS,
  isHiddenByStyle,
  isDisabledFormElement,
  isLabelForDisabledControl,
  isInsideNativeSelect,
  hasOnlyNonTextCharacters,
} from "../utils/visibility";
import { hasUnreliableVisualEffects } from "../utils/filters";

type RGB = [number, number, number];

interface TextPaint {
  color: RGB;
  alpha: number;
  large: boolean;
  groups: OpacityGroup[];
  shadows: TextShadow[];
}

/** Paint the translucent layers (innermost first) over a gradient stop. */
function applyOverlays(stop: RGB, gradient: GradientBackground): RGB {
  // Translucent layer — the gradient still shows through it
  return compositeStack(gradient.overlays, stop);
}

function compositeText({ color, alpha, groups, shadows }: TextPaint, background: RGB, stop?: RGB) {
  // Composite semi-transparent foreground over background
  let foreground = compositeColors(color, background, alpha);

  // Factor in element opacity: composite effective fg over bg at given opacity
  for (const { parent, opacity } of groups) {
    const backdrop: RGB | null = parent
      ? getEffectiveBackgroundColor(parent, stop)
      : [255, 255, 255];
    if (!backdrop) return;
    foreground = compositeColors(foreground, backdrop, opacity);
    background = compositeColors(background, backdrop, opacity);
    if (shadows.length)
      shadows = shadows.map((shadow) => ({
        ...shadow,
        color: compositeColors(shadow.color, backdrop, opacity),
      }));
  }
  return { foreground, background, shadows };
}

function describeColor(color: RGB): string {
  return `${rgbToHex(color)} rgb(${color.join(", ")})`;
}

function contrastViolation(
  element: Element,
  ruleId: string,
  level: "AA" | "AAA",
  threshold: number,
  foreground: RGB,
  background: RGB | "gradient",
  ratio: number,
): Violation {
  const roundedRatio = Math.round(ratio * 100) / 100;
  const enhanced = level === "AAA" ? " enhanced" : "";
  const backgroundDescription = background === "gradient" ? background : describeColor(background);
  const suggestion = `Adjust the text color (${rgbToHex(foreground)}) or background (${background === "gradient" ? background : rgbToHex(background)}) to reach ${threshold}:1 contrast.`;

  return {
    ruleId,
    selector: getSelector(element),
    html: contrastHtml(element),
    element,
    impact: "serious",
    message: `Insufficient${enhanced} color contrast ratio of ${roundedRatio}:1 (required ${threshold}:1).`,
    context: `foreground: ${describeColor(foreground)}, background: ${backgroundDescription}, ratio: ${roundedRatio}:1, required: ${threshold}:1`,
    fix: { type: "suggest", suggestion },
  };
}

function contrastHtml(element: Element): string {
  if (!element.matches("input, textarea, select")) return getHtmlSnippet(element);
  const field = element.cloneNode(false) as Element;
  field.removeAttribute("value");
  return getHtmlSnippet(field);
}

const NON_TEXT_INPUTS = /^(hidden|checkbox|radio|range|color|image|file)$/;

function isTextField(el: Element): el is HTMLInputElement | HTMLTextAreaElement {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
}

function* contrastTargets(body: Element, includeShadowDom: boolean): Generator<Element> {
  const pending: Node[] = [body];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.nodeType === Node.TEXT_NODE) {
      // Skip non-text characters (symbols, punctuation, math operators)
      if (!node.textContent || hasOnlyNonTextCharacters(node.textContent)) continue;
      const parent = composedParent(node as Text);
      if (parent) yield parent;
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as Element;
    if (isTextField(el)) {
      if (!NON_TEXT_INPUTS.test(el.type)) yield el;
      continue;
    }
    if (el instanceof HTMLSelectElement) {
      if (
        Array.from(el.options).some(
          (option) => option.selected && (option.getAttribute("label") || option.text).trim(),
        )
      )
        yield el;
      continue;
    }
    const children = includeShadowDom ? composedChildren(el) : el.childNodes;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if (!includeShadowDom && el.shadowRoot && !(child as Element | Text).assignedSlot) continue;
      pending.push(child);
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
  // Skip elements inside aria-disabled containers
  if (isDisabledFormElement(el) || isLabelForDisabledControl(el, doc)) return false;
  return !isHiddenByStyle(el);
}

function getTextPaint(el: Element): TextPaint | undefined {
  let style = getCachedComputedStyle(el);
  let placeholderOpacity = 1;
  if (isTextField(el) && !el.value.trim()) {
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

  const groups: OpacityGroup[] = [];
  // Skip effectively invisible elements
  if (getAccumulatedOpacity(el, groups) === 0) return;

  // Parse text-shadow for three-way contrast computation
  const textShadow = style.textShadow;
  let shadows: TextShadow[] | null = [];
  if (textShadow && textShadow !== "none" && textShadow !== "initial") {
    shadows = parseTextShadow(textShadow);
    if (!shadows) return; // unparseable → skip (conservative)
  }

  // Bail out on visual effects that make contrast unreliable
  if (hasUnreliableVisualEffects(el)) return;

  // Skip elements where a pseudo-element provides a visual background
  if (hasPseudoElementBackground(el)) return;

  const color = parseColor(style.color);
  if (!color) return;

  // Extract foreground alpha
  const alpha = parseColorAlpha(style.color) * placeholderOpacity;
  // Skip transparent/zero-opacity text
  if (alpha === 0) return;

  // Skip text that may be visually overlaid on an image/video element
  if (mayBeOverImage(el)) return;

  return { color, alpha, groups, shadows, large: isLargeText(style) };
}

/** Check gradient background contrast and return a violation if insufficient. */
function checkElementContrast(
  element: Element,
  ruleId: string,
  level: "AA" | "AAA",
): Violation | undefined {
  const paint = getTextPaint(element);
  if (!paint) return;
  const threshold = level === "AAA" ? (paint.large ? 4.5 : 7) : paint.large ? 3 : 4.5;

  // If no solid background found, check ancestor chain for gradient backgrounds
  const base = getBackground(element);
  if (!base) return;
  // Gradient + text-shadow is too complex — skip
  const gradient = !Array.isArray(base);
  if (gradient && paint.shadows.length) return;
  const stops = gradient ? parseGradientStops(base.bgImage, base.behind) : [base];

  // Use the gradient stop that gives the BEST contrast with fg.
  // ACT rule afw4f7: if the highest possible contrast of any text
  // character meets the threshold, the element passes. Only flag
  // when even the best stop fails.
  let bestRatio = 0;
  let best: { foreground: RGB; background: RGB } | undefined;
  for (const stop of stops) {
    const colors = gradient
      ? compositeText(paint, applyOverlays(stop, base), stop)
      : compositeText(paint, stop);
    if (!colors) return;
    const { foreground, background, shadows } = colors;
    if (
      !gradient &&
      !shadows.length &&
      foreground.every((channel, index) => channel === background[index]) &&
      isAriaHidden(element)
    )
      return;
    const ratio = getContrastWithShadow(foreground, background, shadows);
    if (ratio >= threshold) return;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = colors;
    }
  }
  if (best)
    return contrastViolation(
      element,
      ruleId,
      level,
      threshold,
      best.foreground,
      gradient ? "gradient" : best.background,
      bestRatio,
    );
}

export function checkContrast(
  doc: Document,
  ruleId: string,
  level: "AA" | "AAA",
  includeShadowDom = true,
) {
  const violations = [];
  const body = doc.body;
  if (!body) return [];

  const checked = new Set<Element>();

  for (const el of contrastTargets(body, includeShadowDom)) {
    if (checked.has(el)) continue;
    checked.add(el);
    if (!shouldCheckText(el, doc)) continue;

    const violation = checkElementContrast(el, ruleId, level);
    if (violation) violations.push(violation);
  }
  return violations;
}
