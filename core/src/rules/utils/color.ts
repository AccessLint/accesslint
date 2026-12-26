import { composedParent, getWindow } from "./dom";
import { parseColorFunction } from "./color-spaces";
import { auditCache, clearAuditCache } from "./audit-cache";

type RGB = [number, number, number];

const styles = auditCache<Element, CSSStyleDeclaration>({ standalone: true });
const backgrounds = auditCache<Element, RGB | null>({ standalone: true });
const overImage = auditCache<Element, boolean>({ standalone: true });

const inheritedCaches: (() => unknown)[] = [];

export function inheritedStyle<T>(read: (el: Element) => T | undefined, fallback: T) {
  const values = auditCache<Element, T>();
  inheritedCaches.push(values);
  return function resolve(el: Element): T {
    const cache = values();
    const path: Element[] = [];
    let result = fallback;
    for (let current: Element | null = el; current; current = composedParent(current)) {
      const cached = cache?.get(current);
      if (cached !== undefined) {
        result = cached;
        break;
      }
      if (cache) path.push(current);
      const own = read(current);
      if (own !== undefined) {
        result = own;
        break;
      }
    }
    if (cache) for (const node of path) cache.set(node, result);
    return result;
  };
}

// null = not yet tested; real browsers return 'none', DOM-only runtimes return '' (unimplemented)
let _pseudoElementStylesSupported: boolean | null = null;

export function supportsPseudoElementStyles(): boolean {
  if (_pseudoElementStylesSupported !== null) return _pseudoElementStylesSupported;
  if (typeof getComputedStyle !== "function" || typeof document === "undefined") {
    return (_pseudoElementStylesSupported = false);
  }
  // Must be attached to the document: Chrome 147+ returns "" for pseudo-element
  // content on detached elements, making the check a false negative.
  const div = document.createElement("div");
  const root = document.body ?? document.documentElement;
  root.appendChild(div);
  const content = getComputedStyle(div, "::before").content;
  root.removeChild(div);
  _pseudoElementStylesSupported = content !== "";
  return _pseudoElementStylesSupported;
}

export function clearColorCaches(): void {
  clearAuditCache(styles);
  clearAuditCache(backgrounds);
  clearAuditCache(overImage);
  for (const cache of inheritedCaches) clearAuditCache(cache);
}

export function getCachedComputedStyle(el: Element): CSSStyleDeclaration {
  const cache = styles();
  let style = cache.get(el);
  if (style) return style;
  const win = getWindow(el);
  style = win ? win.getComputedStyle(el) : getComputedStyle(el);
  cache.set(el, style);
  return style;
}

export function getLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function getContrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const NAMED_COLORS: Record<string, [number, number, number]> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  red: [255, 0, 0],
  green: [0, 128, 0],
  blue: [0, 0, 255],
  yellow: [255, 255, 0],
  orange: [255, 165, 0],
  purple: [128, 0, 128],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  silver: [192, 192, 192],
  maroon: [128, 0, 0],
  navy: [0, 0, 128],
  teal: [0, 128, 128],
  aqua: [0, 255, 255],
  fuchsia: [255, 0, 255],
  lime: [0, 255, 0],
  olive: [128, 128, 0],
};

export function parseColor(color: string): [number, number, number] | null {
  const trimmed = color.trim().toLowerCase();

  // Named colors
  if (NAMED_COLORS[trimmed]) return NAMED_COLORS[trimmed];

  // Hex: #RGB, #RRGGBB
  const hex3 = trimmed.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])[0-9a-f]?$/);
  if (hex3) {
    return [
      parseInt(hex3[1] + hex3[1], 16),
      parseInt(hex3[2] + hex3[2], 16),
      parseInt(hex3[3] + hex3[3], 16),
    ];
  }
  const hex6 = trimmed.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})(?:[0-9a-f]{2})?$/);
  if (hex6) {
    return [parseInt(hex6[1], 16), parseInt(hex6[2], 16), parseInt(hex6[3], 16)];
  }

  // Legacy comma-separated: rgb(r, g, b) / rgba(r, g, b, a)
  const comma = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+)?\s*\)/);
  if (comma) {
    return [parseInt(comma[1]), parseInt(comma[2]), parseInt(comma[3])];
  }
  // Modern space-separated (CSS Color Level 4): rgb(r g b) / rgb(r g b / a)
  const space = color.match(/rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*[\d.]+%?)?\s*\)/);
  if (space) {
    return [parseInt(space[1]), parseInt(space[2]), parseInt(space[3])];
  }

  // oklch() / oklab() / lab() / lch() / color() — Chromium leaves these
  // unconverted in computed styles.
  return parseColorFunction(trimmed)?.rgb ?? null;
}

/**
 * Extract the alpha channel from a CSS color string.
 * Returns 1.0 if no alpha is specified.
 */
export function parseColorAlpha(color: string): number {
  const hex = color.trim().match(/^#(?:[\da-f]{3}([\da-f])|[\da-f]{6}([\da-f]{2}))$/i);
  if (hex) return hex[1] ? parseInt(hex[1], 16) / 15 : parseInt(hex[2], 16) / 255;
  // Legacy: rgba(r, g, b, a)
  const legacy = color.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)/);
  if (legacy) return parseFloat(legacy[1]);
  // Modern: rgb(r g b / a) or rgba(r g b / a)
  const modern = color.match(/rgba?\([^)]+\/\s*([\d.]+%?)\s*\)/);
  if (modern) {
    const val = modern[1];
    return val.endsWith("%") ? parseFloat(val) / 100 : parseFloat(val);
  }
  // oklch(l c h / a), color(srgb r g b / a), and friends
  return parseColorFunction(color.trim().toLowerCase())?.alpha ?? 1.0;
}

/**
 * Composite a semi-transparent foreground color over an opaque background.
 * Returns the resulting opaque RGB color.
 */
export function compositeColors(
  fg: [number, number, number],
  bg: [number, number, number],
  alpha: number,
): [number, number, number] {
  return [
    Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
    Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
    Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
  ];
}

interface BackgroundLayer {
  element: Element;
  overlay?: { color: RGB; alpha: number };
}

/**
 * Composite a stack of semi-transparent layers (outermost first) over a base color.
 */
function compositeStack(
  layers: BackgroundLayer[],
  base: RGB | null,
  cache: WeakMap<Element, RGB | null>,
): RGB | null {
  let result = base;
  // Apply layers from outermost (bottom of stack) to innermost (top of stack)
  for (let i = layers.length - 1; i >= 0; i--) {
    const { element, overlay } = layers[i];
    if (result && overlay) result = compositeColors(overlay.color, result, overlay.alpha);
    cache.set(element, result);
  }
  return result;
}

export function getEffectiveBackgroundColor(el: Element): RGB | null {
  const cache = backgrounds();
  const layers: BackgroundLayer[] = [];
  for (let current: Element | null = el; current; current = composedParent(current)) {
    const cached = cache.get(current);
    if (cached !== undefined) return compositeStack(layers, cached, cache);
    const layer: BackgroundLayer = { element: current };
    layers.push(layer);
    const style = getCachedComputedStyle(current);
    const bgImg = style.backgroundImage;
    if (bgImg && bgImg !== "none" && bgImg !== "initial") {
      // A gradient paints on top of the element's own backgroundColor, so that
      // color is not what shows behind the text. Return null so the caller
      // evaluates the gradient stops instead.
      if (bgImg.includes("gradient(")) return compositeStack(layers, null, cache);
      // Background image found — composite accumulated layers over
      // the solid backgroundColor if available, otherwise return null.
      const bg = style.backgroundColor;
      const base = bg && !isTransparent(bg) ? parseColor(bg) : null;
      return compositeStack(layers, base, cache);
    }
    const bg = style.backgroundColor;
    // Skip fully transparent
    if (isTransparent(bg)) continue;
    const alpha = parseColorAlpha(bg);
    // Skip nearly transparent (< 1% opacity)
    if (alpha < 0.01) continue;
    const color = parseColor(bg);
    if (!color) continue;
    // Opaque background — composite any accumulated layers over it and return
    if (alpha >= 1) return compositeStack(layers, color, cache);
    // Semi-transparent — accumulate for compositing
    layer.overlay = { color, alpha };
  }
  // Default to white; composite any accumulated layers over it
  return compositeStack(layers, [255, 255, 255], cache);
}

/**
 * Split a string by commas, respecting parentheses.
 * e.g. "to right, rgb(255, 0, 0), blue 50%" → ["to right", "rgb(255, 0, 0)", "blue 50%"]
 */
export function splitByComma(content: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < content.length; i++) {
    if (content[i] === "(") depth++;
    else if (content[i] === ")") depth--;
    else if (content[i] === "," && depth === 0) {
      segments.push(content.slice(start, i).trim());
      start = i + 1;
    }
  }
  segments.push(content.slice(start).trim());
  return segments;
}

/**
 * Isolate the color from a gradient stop segment, dropping any trailing
 * position. Parenthesis-aware so that `rgba(0, 0, 0, 0.5) 25%` and
 * `color-mix(in srgb, red 50%, blue) 3em` split at the right place.
 */
function gradientStopColor(segment: string): string {
  const fn = segment.match(/^[a-z-]+\(/i);
  if (!fn) return segment.split(/\s+/)[0];
  let depth = 0;
  for (let i = fn[0].length - 1; i < segment.length; i++) {
    if (segment[i] === "(") depth++;
    else if (segment[i] === ")" && --depth === 0) return segment.slice(0, i + 1);
  }
  return segment;
}

/**
 * Extract color stops from a CSS gradient value.
 * Returns parsed RGB colors for each stop, skipping positions/angles.
 * Semi-transparent stops (including "transparent") are composited over the
 * provided fallback, which is the color painted behind the gradient.
 */
export function parseGradientStops(
  bgImage: string,
  transparentFallback: [number, number, number] = [255, 255, 255],
): [number, number, number][] {
  const colors: [number, number, number][] = [];
  // Match the outermost gradient function — use balanced parens matching
  const gradIdx = bgImage.search(/(?:linear|radial|conic)-gradient\(/);
  if (gradIdx === -1) return colors;
  const openParen = bgImage.indexOf("(", gradIdx);
  if (openParen === -1) return colors;
  // Find matching close paren
  let depth = 1;
  let i = openParen + 1;
  for (; i < bgImage.length && depth > 0; i++) {
    if (bgImage[i] === "(") depth++;
    else if (bgImage[i] === ")") depth--;
  }
  const content = bgImage.slice(openParen + 1, i - 1);

  const segments = splitByComma(content);
  for (const seg of segments) {
    const trimmed = seg.trim();
    // Skip direction tokens like "to right", "90deg", etc.
    if (/^(to\s|[\d.]+deg|[\d.]+turn|[\d.]+rad)/i.test(trimmed)) continue;

    const colorPart = gradientStopColor(trimmed);

    // Handle "transparent" keyword
    if (colorPart === "transparent") {
      colors.push(transparentFallback);
      continue;
    }

    const parsed = parseColor(colorPart);
    if (!parsed) continue;
    const alpha = parseColorAlpha(colorPart);
    // A translucent stop shows the color painted behind the gradient
    colors.push(alpha < 1 ? compositeColors(parsed, transparentFallback, alpha) : parsed);
  }
  return colors;
}

const MEDIA = "img, picture, video, svg";

/**
 * Detects whether text may be visually overlaid on an image via CSS
 * positioning. Checks sibling branches for media elements (<img>, <picture>,
 * <video>, <svg>) — including those nested inside wrapper divs — and for
 * positioned siblings with CSS background-image. Returns true when either
 * the text or a sibling visual element is positioned out of normal flow
 * within a shared positioning context — the common hero/card overlay pattern.
 */
export function mayBeOverImage(el: Element): boolean {
  const cache = overImage();
  const cached = cache.get(el);
  if (cached !== undefined) return cached;
  const result = _checkOverImage(el);
  cache.set(el, result);
  return result;
}

function overlaps(el: Element, sibling: Element): boolean {
  const text = el.getBoundingClientRect();
  if (!text.width || !text.height) return true;
  const other = sibling.getBoundingClientRect();
  return (
    other.width > 0 &&
    other.height > 0 &&
    text.left < other.right &&
    other.left < text.right &&
    text.top < other.bottom &&
    other.top < text.bottom
  );
}

function _checkOverImage(el: Element): boolean {
  let current: Element | null = el;
  let textIsOutOfFlow = false;
  let branch: Element | null = null;

  while (current) {
    const style = getCachedComputedStyle(current);
    const pos = style.position;

    // At a positioning context, check sibling branches for visual backgrounds
    if (current !== el && (pos !== "static" || textIsOutOfFlow)) {
      for (const child of current.shadowRoot?.children ?? current.children) {
        if (child === branch) continue;
        const childStyle = getCachedComputedStyle(child);
        const positioned = childStyle.position === "absolute" || childStyle.position === "fixed";
        if (!textIsOutOfFlow && !positioned) continue;
        if (childStyle.opacity === "0" || !overlaps(el, child)) continue;
        // Media element (direct or nested in wrapper div)
        if (child.matches(MEDIA)) return true;
        for (const media of child.querySelectorAll(MEDIA)) {
          if (overlaps(el, media)) return true;
        }
        // Positioned sibling with CSS background-image (hero/card backdrop pattern)
        const bgImg = childStyle.backgroundImage;
        if (bgImg && bgImg !== "none" && bgImg !== "initial") return true;
      }
      // Only check the nearest positioning context for the text
      if (textIsOutOfFlow && pos !== "static") break;
    }

    const bg = style.backgroundColor;
    if (bg && !isTransparent(bg) && parseColorAlpha(bg) >= 1) break;
    if (pos === "absolute" || pos === "fixed") textIsOutOfFlow = true;
    branch = current;
    current = composedParent(current);
  }
  return false;
}

/** Convert a CSS font-size value to pixels. Handles px and pt units. */
function fontSizeToPx(raw: string): number {
  const value = parseFloat(raw);
  if (raw.endsWith("pt")) return value * (4 / 3); // 1pt = 4/3 px
  return value; // px or unitless
}

export function isLargeText(style: CSSStyleDeclaration): boolean {
  const fontSizePx = fontSizeToPx(style.fontSize);
  const fontWeight = parseInt(style.fontWeight) || (style.fontWeight === "bold" ? 700 : 400);
  // Large text: >= 18pt (24px) or >= 14pt (18.66px) bold.
  // Use small tolerance (0.5px) for DOM environments with imprecise pt→px conversion.
  return fontSizePx >= 23.5 || (fontSizePx >= 18.5 && fontWeight >= 700);
}

export interface TextShadow {
  color: [number, number, number];
  blur: number;
  alpha?: number;
}

/**
 * Parse a CSS text-shadow value into structured shadow objects.
 * Computed styles always use rgb()/rgba() format.
 * Returns null if any shadow is unparseable.
 */
export function parseTextShadow(textShadow: string): TextShadow[] | null {
  const parts = splitByComma(textShadow);
  const shadows: TextShadow[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    // Extract rgb()/rgba() color
    const value = trimmed.match(/\b[a-z]+\([^)]+\)|#[\da-f]+|\b[a-z]+\b/i)?.[0];
    if (!value) return null;
    if (value === "transparent") continue;
    const color = parseColor(value);
    if (!color) return null;
    const alpha = parseColorAlpha(value);
    if (alpha === 0) continue;
    // Extract px lengths (offset-x, offset-y, optional blur)
    const [x, y, blur = 0] = trimmed.replace(value, "").trim().split(/\s+/).map(parseFloat);
    const offset = Math.max(Math.abs(x), Math.abs(y));
    if (!Number.isFinite(offset + blur)) return null;
    if ((!offset && !blur) || offset > Math.max(1, blur)) continue;
    shadows.push(alpha < 1 ? { color, blur, alpha } : { color, blur });
  }
  return shadows;
}

function isTransparent(bg: string): boolean {
  return bg === "transparent" || bg === "rgba(0, 0, 0, 0)" || bg === "rgba(0 0 0 / 0)";
}

/**
 * Check if an element (or an ancestor up to the nearest opaque background)
 * has a ::before or ::after pseudo-element that provides a visual background.
 */
export function rgbToHex([r, g, b]: [number, number, number]): string {
  return "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("");
}

/**
 * Compute the effective contrast considering text shadows.
 * Uses the maximum of: fg-vs-bg, fg-vs-shadow, shadow-vs-bg for each shadow.
 */
export function getContrastWithShadow(
  fg: [number, number, number],
  bg: [number, number, number],
  shadows: TextShadow[],
): number {
  const fgLum = getLuminance(fg[0], fg[1], fg[2]);
  const bgLum = getLuminance(bg[0], bg[1], bg[2]);
  let best = getContrastRatio(fgLum, bgLum);
  for (const shadow of shadows) {
    const color = compositeColors(shadow.color, bg, shadow.alpha ?? 1);
    const sLum = getLuminance(...color);
    best = Math.max(best, getContrastRatio(fgLum, sLum), getContrastRatio(sLum, bgLum));
  }
  return best;
}

export interface OpacityGroup {
  parent: Element | null;
  opacity: number;
}

/**
 * Walk up the tree and multiply opacity values.
 * Returns the accumulated opacity (0–1).
 */
export function getAccumulatedOpacity(el: Element, groups?: OpacityGroup[]): number {
  let opacity = 1;
  let current: Element | null = el;
  while (current) {
    const style = getCachedComputedStyle(current);
    const o = parseFloat(style.opacity);
    current = composedParent(current);
    if (o < 1) {
      groups?.push({ parent: current, opacity: o });
      opacity *= o;
    }
  }
  return opacity;
}

const pseudoBackground = inheritedStyle<boolean>((current) => {
  for (const pseudo of ["::before", "::after"] as const) {
    try {
      const win = getWindow(current);
      const ps = win ? win.getComputedStyle(current, pseudo) : getComputedStyle(current, pseudo);
      const content = ps.content;
      // No pseudo-element if generated content is absent.
      // An empty string can still render a visual background.
      if (!content || content === "none" || content === "normal") continue;
      // Check for non-transparent background color
      const bgColor = ps.backgroundColor;
      if (bgColor && !isTransparent(bgColor) && parseColorAlpha(bgColor) >= 0.1) return true;
      // Check for background image
      const bgImg = ps.backgroundImage;
      if (bgImg && bgImg !== "none" && bgImg !== "initial") return true;
      // Check for absolute/fixed positioning with meaningful dimensions
      const pos = ps.position;
      if (pos === "absolute" || pos === "fixed") {
        const w = parseFloat(ps.width);
        const h = parseFloat(ps.height);
        if (w > 1 && h > 1) return true;
      }
    } catch {
      // Some DOM-only environments don't support pseudo-element styles
    }
  }
  // Stop at the nearest opaque background ancestor
  const style = getCachedComputedStyle(current);
  const bg = style.backgroundColor;
  if (bg && !isTransparent(bg) && parseColorAlpha(bg) >= 1) return false;
}, false);

export function hasPseudoElementBackground(el: Element): boolean {
  return supportsPseudoElementStyles() && pseudoBackground(el);
}
