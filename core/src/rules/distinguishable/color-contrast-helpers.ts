import { getSelector, getHtmlSnippet } from "../utils/selector";
import { composedChildren, composedParent } from "../utils/dom";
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
} from "../utils/color";
import type { TextShadow } from "../utils/color";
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

interface BackgroundLayer {
  color: [number, number, number];
  alpha: number;
}

interface GradientBackground {
  bgImage: string;
  /** Opaque color painted behind the gradient, for translucent stops. */
  behind: [number, number, number];
  /** Translucent layers painted over the gradient, innermost first. */
  overlays: BackgroundLayer[];
}

/** Resolve the opaque color painted behind a gradient element. */
function colorBehindGradient(gradientEl: Element): [number, number, number] {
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
  let current: Element | null = el;
  while (current) {
    const style = getCachedComputedStyle(current);
    const bgImg = style.backgroundImage;
    if (bgImg && bgImg !== "none" && bgImg !== "initial") {
      if (!bgImg.includes("gradient(")) return null;
      return { bgImage: bgImg, behind: colorBehindGradient(current), overlays };
    }
    const bg = style.backgroundColor;
    if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)" || bg === "rgba(0 0 0 / 0)") {
      current = composedParent(current);
      continue;
    }
    const alpha = parseColorAlpha(bg);
    // Nearly transparent — keep looking
    if (alpha < 0.01) {
      current = composedParent(current);
      continue;
    }
    const color = parseColor(bg);
    if (!color) return null;
    // Opaque background found — no gradient shows through
    if (alpha >= 1) return null;
    // Translucent layer — the gradient still shows through it
    overlays.push({ color, alpha });
    current = composedParent(current);
  }
  return null;
}

/** Paint the translucent layers (innermost first) over a gradient stop. */
function applyOverlays(
  stop: [number, number, number],
  overlays: BackgroundLayer[],
): [number, number, number] {
  let result = stop;
  for (let i = overlays.length - 1; i >= 0; i--) {
    result = compositeColors(overlays[i].color, result, overlays[i].alpha);
  }
  return result;
}

/** Check gradient background contrast and return a violation if insufficient. */
function checkGradientContrast(
  el: Element,
  fg: [number, number, number],
  fgAlpha: number,
  accumulatedOpacity: number,
  threshold: number,
  ruleId: string,
  level: "AA" | "AAA",
  gradient: GradientBackground,
) {
  const stops = parseGradientStops(gradient.bgImage, gradient.behind).map((stop) =>
    applyOverlays(stop, gradient.overlays),
  );
  if (stops.length === 0) return null;

  // Use the gradient stop that gives the BEST contrast with fg.
  // ACT rule afw4f7: if the highest possible contrast of any text
  // character meets the threshold, the element passes. Only flag
  // when even the best stop fails.
  let bestRatio = 0;
  let bestBg = stops[0];
  for (const stop of stops) {
    let testFg = fg;
    if (fgAlpha < 1) testFg = compositeColors(fg, stop, fgAlpha);
    if (accumulatedOpacity < 1) testFg = compositeColors(testFg, stop, accumulatedOpacity);
    const r = getContrastRatio(
      getLuminance(testFg[0], testFg[1], testFg[2]),
      getLuminance(stop[0], stop[1], stop[2]),
    );
    if (r > bestRatio) {
      bestRatio = r;
      bestBg = stop;
    }
  }

  if (bestRatio >= threshold) return null;

  let effectiveFg = fg;
  if (fgAlpha < 1) effectiveFg = compositeColors(fg, bestBg, fgAlpha);
  if (accumulatedOpacity < 1)
    effectiveFg = compositeColors(effectiveFg, bestBg, accumulatedOpacity);
  const roundedRatio = Math.round(bestRatio * 100) / 100;
  return {
    ruleId,
    element: el,
    selector: getSelector(el),
    html: getHtmlSnippet(el),
    impact: "serious" as const,
    message: `Insufficient${level === "AAA" ? " enhanced" : ""} color contrast ratio of ${roundedRatio}:1 (required ${threshold}:1).`,
    context: `foreground: ${rgbToHex(effectiveFg)} rgb(${effectiveFg.join(", ")}), background: gradient, ratio: ${roundedRatio}:1, required: ${threshold}:1`,
    fix: {
      type: "suggest" as const,
      suggestion: `Change the text color or gradient background so the contrast ratio meets ${threshold}:1. The current foreground is ${rgbToHex(effectiveFg)}.`,
    },
  };
}

function* renderedText(body: Element, includeShadowDom: boolean): Generator<Text> {
  const pending: Node[] = [body];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.nodeType === Node.TEXT_NODE) {
      yield node as Text;
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as Element;
    const children = includeShadowDom ? composedChildren(el) : el.childNodes;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if (!includeShadowDom && el.shadowRoot && !(child as Element | Text).assignedSlot) continue;
      pending.push(child);
    }
  }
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

  for (const node of renderedText(body, includeShadowDom)) {
    if (!node.textContent || !node.textContent.trim()) continue;

    // Skip non-text characters (symbols, punctuation, math operators)
    if (hasOnlyNonTextCharacters(node.textContent)) continue;

    const el = composedParent(node);
    if (!el) continue;
    if (checked.has(el)) continue;
    checked.add(el);

    if (NON_TEXT_TAGS.has(el.tagName)) continue;
    if (el.namespaceURI === "http://www.w3.org/2000/svg" && el.closest("title, desc, metadata"))
      continue;

    // Skip <body> and <html> text nodes
    const tag = el.tagName;
    if (tag === "BODY" || tag === "HTML") continue;

    // Skip elements inside native <select> — browser-controlled rendering
    if (isInsideNativeSelect(el)) continue;

    if (isDisabledFormElement(el)) continue;
    if (isLabelForDisabledControl(el, doc)) continue;
    // Skip elements inside aria-disabled containers
    if (isInAriaDisabledGroup(el)) continue;
    if (isHiddenByStyle(el)) continue;

    const style = getCachedComputedStyle(el);

    // Skip transparent/zero-opacity text
    if (parseFloat(style.opacity) === 0) continue;

    const accumulatedOpacity = getAccumulatedOpacity(el);
    // Skip effectively invisible elements
    if (accumulatedOpacity < 0.1) continue;

    // Parse text-shadow for three-way contrast computation
    const textShadow = style.textShadow;
    let parsedShadows: TextShadow[] | null = null;
    if (textShadow && textShadow !== "none" && textShadow !== "initial") {
      parsedShadows = parseTextShadow(textShadow);
      if (!parsedShadows) continue; // unparseable → skip (conservative)
    }

    // Bail out on visual effects that make contrast unreliable
    if (hasUnreliableVisualEffects(el)) continue;

    // Skip elements where a pseudo-element provides a visual background
    if (hasPseudoElementBackground(el)) continue;

    const fg = parseColor(style.color);
    if (!fg) continue;

    // Extract foreground alpha
    const fgAlpha = parseColorAlpha(style.color);
    if (fgAlpha === 0) continue;

    // Skip text that may be visually overlaid on an image/video element
    if (mayBeOverImage(el)) continue;

    const threshold = level === "AAA" ? (isLargeText(el) ? 4.5 : 7) : isLargeText(el) ? 3 : 4.5;

    const bg = getEffectiveBackgroundColor(el);

    // If no solid background found, check ancestor chain for gradient backgrounds
    if (!bg) {
      // Gradient + text-shadow is too complex — skip
      if (parsedShadows) continue;
      const gradientInfo = findAncestorGradient(el);
      if (gradientInfo) {
        const violation = checkGradientContrast(
          el,
          fg,
          fgAlpha,
          accumulatedOpacity,
          threshold,
          ruleId,
          level,
          gradientInfo,
        );
        if (violation) violations.push(violation);
      }
      continue;
    }

    // Composite semi-transparent foreground over background
    let effectiveFg = fg;
    if (fgAlpha < 1) {
      effectiveFg = compositeColors(fg, bg, fgAlpha);
    }

    // Factor in element opacity: composite effective fg over bg at given opacity
    if (accumulatedOpacity < 1) {
      effectiveFg = compositeColors(effectiveFg, bg, accumulatedOpacity);
    }

    if (
      !parsedShadows &&
      effectiveFg.every((channel, i) => channel === bg[i]) &&
      isAriaHidden(el)
    ) {
      continue;
    }

    const fgLum = getLuminance(effectiveFg[0], effectiveFg[1], effectiveFg[2]);
    const bgLum = getLuminance(bg[0], bg[1], bg[2]);
    const ratio = parsedShadows
      ? getContrastWithShadow(effectiveFg, bg, parsedShadows)
      : getContrastRatio(fgLum, bgLum);

    if (ratio < threshold) {
      const roundedRatio = Math.round(ratio * 100) / 100;
      const fgHex = rgbToHex(effectiveFg);
      const bgHex = rgbToHex(bg);
      violations.push({
        ruleId,
        element: el,
        selector: getSelector(el),
        html: getHtmlSnippet(el),
        impact: "serious" as const,
        message: `Insufficient${level === "AAA" ? " enhanced" : ""} color contrast ratio of ${roundedRatio}:1 (required ${threshold}:1).`,
        context: `foreground: ${fgHex} rgb(${effectiveFg.join(", ")}), background: ${bgHex} rgb(${bg.join(", ")}), ratio: ${roundedRatio}:1, required: ${threshold}:1`,
        fix: {
          type: "suggest" as const,
          suggestion: `Change the text color or background color so the contrast ratio meets ${threshold}:1. Current foreground is ${fgHex}, background is ${bgHex}.`,
        },
      });
    }
  }

  return violations;
}
