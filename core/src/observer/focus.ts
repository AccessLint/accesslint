import { getAccessibleName, getComputedRole, getSelector } from "@accesslint/core";
import { getContrastRatio, getLuminance, parseColor, parseColorAlpha } from "../rules/utils/color";

export interface FocusPreview {
  selector: string;
  role: string | null;
  name: string;
}

export interface FocusObservation extends FocusPreview {
  bounds: [number, number, number, number];
  visibility: "hidden" | "visible" | "offscreen" | "partial" | "obscured" | "uncertain";
  blocked?: number;
  samples?: number;
  obscuredBy?: string[];
  outline?: { color: string; background: string; ratio?: number };
}

export function observationSelector(element: Element, preferTestIds: boolean): string {
  const id = preferTestIds && element.getAttribute("data-testid");
  const doc = element.ownerDocument;
  if (id && element.getRootNode() === doc && doc.defaultView?.CSS?.escape) {
    const candidate = `[data-testid="${doc.defaultView.CSS.escape(id)}"]`;
    if (doc.querySelectorAll(candidate).length === 1) return candidate;
  }
  return getSelector(element);
}

function focusPath(doc: Document) {
  let element = doc.activeElement;
  if (!element || element === doc.body || element === doc.documentElement) return null;
  const path: { root: Document | ShadowRoot; target: Element }[] = [{ root: doc, target: element }];
  for (let root = element.shadowRoot; root?.activeElement; root = element.shadowRoot) {
    element = root.activeElement;
    path.push({ root, target: element });
  }
  return { element, path };
}

function describeFocus(element: Element, preferTestIds: boolean): FocusPreview {
  return {
    selector: observationSelector(element, preferTestIds),
    role: getComputedRole(element),
    name: getAccessibleName(element).slice(0, 120),
  };
}

export function previewFocus(doc: Document, preferTestIds: boolean): FocusPreview | null {
  const active = focusPath(doc);
  return active ? describeFocus(active.element, preferTestIds) : null;
}

function parent(element: Element): Element | null {
  if (element.assignedSlot) return element.assignedSlot;
  if (element.parentElement) return element.parentElement;
  const view = element.ownerDocument.defaultView;
  const root = element.getRootNode();
  return view && root instanceof view.ShadowRoot ? root.host : null;
}

function hasEffects(style: CSSStyleDeclaration): boolean {
  return (
    style.opacity !== "1" ||
    style.filter !== "none" ||
    style.transform !== "none" ||
    style.rotate !== "none" ||
    style.scale !== "none" ||
    style.translate !== "none" ||
    style.clipPath !== "none" ||
    style.maskImage !== "none" ||
    style.mixBlendMode !== "normal"
  );
}

function outline(styles: CSSStyleDeclaration[]): FocusObservation["outline"] {
  const [style, ...ancestors] = styles;
  if (
    style.outlineStyle !== "solid" ||
    parseFloat(style.outlineWidth) <= 0 ||
    parseFloat(style.outlineOffset) < 0 ||
    style.boxShadow !== "none"
  )
    return;
  const color = style.outlineColor;
  const foreground = parseColor(color);
  if (!foreground || parseColorAlpha(color) !== 1) return;
  for (const ancestor of ancestors) {
    if (ancestor.backgroundImage !== "none") return;
    const background = ancestor.backgroundColor;
    const alpha = parseColorAlpha(background);
    if (alpha === 0) continue;
    const rgb = parseColor(background);
    if (alpha !== 1 || !rgb) return;
    const ratio = getContrastRatio(getLuminance(...foreground), getLuminance(...rgb));
    return { color, background, ratio: Number(ratio.toFixed(2)) };
  }
}

export function sampleFocus(doc: Document, preferTestIds: boolean): FocusObservation | null {
  const active = focusPath(doc);
  if (!active) return null;
  const { element, path } = active;
  const { x, y, width, height } = element.getBoundingClientRect();
  const focus: FocusObservation = {
    ...describeFocus(element, preferTestIds),
    bounds: [Math.round(x), Math.round(y), Math.round(width), Math.round(height)],
    visibility: "uncertain",
  };
  const view = doc.defaultView;
  if (!view || element.matches("iframe, frame")) return focus;
  const rects = [...element.getClientRects()].filter((rect) => rect.width && rect.height);
  const ancestors = new Set<Element>();
  for (let node: Element | null = element; node; node = parent(node)) {
    ancestors.add(node);
  }
  const styles = [...ancestors].map((node) => view.getComputedStyle(node));
  if (
    !rects.length ||
    element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false ||
    styles[0].visibility !== "visible" ||
    styles.some((style) => style.opacity === "0")
  ) {
    focus.visibility = "hidden";
    return focus;
  }
  if (styles.some(hasEffects)) return focus;
  const { innerWidth, innerHeight } = view;
  const intersectsViewport = rects.some(
    (rect) => rect.left < innerWidth && rect.right > 0 && rect.top < innerHeight && rect.bottom > 0,
  );
  if (!intersectsViewport) {
    focus.visibility = "offscreen";
    return focus;
  }

  const hitTest = (x: number, y: number): "hit" | "unknown" | Element => {
    for (const { root, target } of path) {
      const stack = root.elementsFromPoint?.(x, y);
      const top = stack?.[0];
      if (!top) return "unknown";
      if (top === target) continue;
      if (target === element && target.contains(top)) return "hit";
      const index = stack.indexOf(target);
      if (index < 0 || top.matches("iframe, frame")) return "unknown";
      let cover: Element | undefined;
      for (let node: Element | null = top; node && !ancestors.has(node); node = parent(node)) {
        const style = view.getComputedStyle(node);
        if (hasEffects(style)) return "unknown";
        if (
          !cover &&
          style.backgroundColor.startsWith("rgb(") &&
          stack.slice(0, index).includes(node)
        ) {
          cover = node;
        }
      }
      return cover ?? "unknown";
    }
    return "hit";
  };

  let hits = 0;
  let outside = 0;
  let blocked = 0;
  const covers = new Set<Element>();
  const fractions = [0.1, 0.5, 0.9];
  for (const rect of rects) {
    for (const u of fractions) {
      for (const v of fractions) {
        const x = rect.x + u * rect.width;
        const y = rect.y + v * rect.height;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
          outside++;
          continue;
        }
        const result = hitTest(x, y);
        if (result === "hit") hits++;
        else if (result !== "unknown") {
          blocked++;
          covers.add(result);
        }
      }
    }
  }
  const samples = rects.length * fractions.length ** 2;
  if (blocked) {
    focus.blocked = blocked;
    focus.samples = samples;
    focus.obscuredBy = [...covers]
      .slice(0, 2)
      .map((cover) => observationSelector(cover, preferTestIds));
  }
  if (hits === samples) {
    focus.visibility = "visible";
    const indicator = outline(styles);
    if (indicator) focus.outline = indicator;
  } else if (blocked === samples) focus.visibility = "obscured";
  else if (outside < samples && hits + outside + blocked === samples) focus.visibility = "partial";
  return focus;
}
