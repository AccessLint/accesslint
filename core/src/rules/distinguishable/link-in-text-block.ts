import { defineElementRule } from "../define-rule";
import { isAriaHidden } from "../utils/aria";
import { isHiddenByStyle } from "../utils/visibility";
import {
  compositeColors,
  getCachedComputedStyle,
  getContrastRatio,
  getEffectiveBackgroundColor,
  getLuminance,
  parseColor,
  parseColorAlpha,
  rgbToHex,
} from "../utils/color";

const BLOCK_DISPLAYS = new Set([
  "block",
  "flex",
  "grid",
  "table",
  "table-cell",
  "list-item",
  "flow-root",
]);

const INLINE_DISPLAYS = new Set(["inline", "inline-block", "inline-flex", "inline-grid"]);

function isRenderedText(el: Element): boolean {
  return !isHiddenByStyle(el) && !el.closest("svg, script, style, noscript");
}

function renderedTextColor(el: Element): [number, number, number] | null {
  const color = getCachedComputedStyle(el).color;
  const rgb = parseColor(color);
  const alpha = parseColorAlpha(color);
  if (!rgb || alpha === 0) return null;
  if (alpha === 1) return rgb;
  const background = getEffectiveBackgroundColor(el);
  return background && compositeColors(rgb, background, alpha);
}

function isSurroundingProse(parent: Element, block: Element): boolean {
  let ancestor: Element | null = parent;
  while (ancestor && ancestor !== block) {
    if (ancestor.tagName === "A") return false;
    if (BLOCK_DISPLAYS.has(getCachedComputedStyle(ancestor).display)) return false;
    ancestor = ancestor.parentElement;
  }
  return ancestor === block && isRenderedText(parent);
}

/**
 * Walk up from `link` to its nearest block-level ancestor.  When that block
 * contains non-link prose (multiple words), return the block and the computed
 * foreground color of the first non-link text node.  A single pass replaces
 * the old findParentTextBlock / hasNonLinkText / getSurroundingTextColor trio.
 */
function getTextBlockContext(
  link: Element,
): { block: Element; textColor: [number, number, number] } | null {
  let block: Element | null = link.parentElement;
  while (block) {
    if (BLOCK_DISPLAYS.has(getCachedComputedStyle(block).display)) break;
    block = block.parentElement;
  }
  if (!block) return null;

  const walker = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let nonLinkText = "";
  let textColor: [number, number, number] | null = null;
  let node: Text | null;

  while ((node = walker.nextNode() as Text | null)) {
    if (!node.data.trim()) continue;
    const parent = node.parentElement;
    if (!parent || !isSurroundingProse(parent, block)) continue;
    nonLinkText += node.data;
    textColor ??= renderedTextColor(parent);
  }

  // Require at least two 3-letter words — ensures real prose, not short
  // labels like "By:" or "Source:" or pipe-separated link lists.
  const words = nonLinkText.match(/\p{L}{3,}/gu);
  if (!textColor || !words || words.length < 2) return null;
  return { block, textColor };
}

function hasDistinctDecoration(style: CSSStyleDeclaration, parentDeco: string): boolean {
  const deco = style.textDecorationLine || style.textDecoration || "";
  return (deco.includes("underline") || deco.includes("line-through")) && deco !== parentDeco;
}

function fontWeight(weight: string): number {
  if (weight === "bold") return 700;
  return parseInt(weight) || 400;
}

function getLinkTextElement(link: Element): Element | null {
  const walker = link.ownerDocument.createTreeWalker(link, NodeFilter.SHOW_TEXT);
  let node: Text | null;
  while ((node = walker.nextNode() as Text | null)) {
    const element = node.parentElement;
    if (node.data.trim() && element && !isAriaHidden(element) && isRenderedText(element))
      return element;
  }
  return null;
}

function isInlineProseLink(link: Element): boolean {
  if (
    link.closest(
      'nav, footer, aside, [role="navigation"], [role="contentinfo"], [role="complementary"]',
    )
  )
    return false;
  if (link.closest('header, [role="banner"]') && !link.closest('p, [role="paragraph"]'))
    return false;
  return INLINE_DISPLAYS.has(getCachedComputedStyle(link).display || "inline");
}

function hasBottomBorder(style: CSSStyleDeclaration): boolean {
  return (
    parseFloat(style.borderBottomWidth) > 0 &&
    style.borderBottomStyle !== "none" &&
    style.borderBottomStyle !== "hidden"
  );
}

function hasNonColorCue(link: Element, text: Element, block: Element): boolean {
  const linkStyle = getCachedComputedStyle(link);
  const blockStyle = getCachedComputedStyle(block);
  const blockDecoration = blockStyle.textDecorationLine || blockStyle.textDecoration || "";
  if (hasDistinctDecoration(linkStyle, blockDecoration)) return true;

  if (hasBottomBorder(linkStyle)) return true;

  const textStyle = getCachedComputedStyle(text);
  const blockWeight = fontWeight(blockStyle.fontWeight);
  if (Math.abs(fontWeight(textStyle.fontWeight) - blockWeight) >= 300) return true;
  if (textStyle.fontStyle !== blockStyle.fontStyle) return true;
  const linkSize = parseFloat(textStyle.fontSize) || 16;
  const blockSize = parseFloat(blockStyle.fontSize) || 16;
  if (blockSize > 0 && linkSize / blockSize >= 1.2) return true;

  // Check descendants (e.g. inner <span> with underline or bold)
  for (const descendant of link.querySelectorAll("*")) {
    if (isHiddenByStyle(descendant)) continue;
    const style = getCachedComputedStyle(descendant);
    if (hasDistinctDecoration(style, blockDecoration)) return true;
    if (Math.abs(fontWeight(style.fontWeight) - blockWeight) >= 300) return true;
  }
  return false;
}

export const linkInTextBlock = defineElementRule({
  id: "distinguishable/link-in-text-block",
  wcag: ["1.4.1"],
  level: "A",
  fixability: "visual",
  browserHint:
    "Screenshot the text block to see how the link blends with surrounding text, then verify your fix (e.g., underline or border) makes the link visually distinct.",
  description: "Links within text blocks must be distinguishable by more than color alone.",
  guidance:
    "Users who cannot perceive color differences need other visual cues to identify links. Links in text should have underlines or other non-color indicators. If using color alone, ensure 3:1 contrast with surrounding text AND provide additional indication on focus/hover.",
  selector: "a[href]",
  skipAriaHidden: false,
  check(link) {
    if (!isInlineProseLink(link)) return;
    const textElement = getLinkTextElement(link);
    if (!textElement) return;
    const context = getTextBlockContext(link);
    if (!context) return;

    // --- Non-color visual distinction ---
    if (hasNonColorCue(link, textElement, context.block)) return;

    // --- Color contrast with surrounding text ---
    const linkColor = renderedTextColor(textElement);
    if (!linkColor) return;
    const ratio = getContrastRatio(getLuminance(...linkColor), getLuminance(...context.textColor));
    if (ratio < 1.1 || ratio >= 3) return;

    return {
      impact: "serious",
      message:
        "Link in text block is not visually distinguishable from surrounding text. Add a non-color visual indicator such as an underline or border.",
      context:
        `link color: ${rgbToHex(linkColor)} rgb(${linkColor.join(", ")}), ` +
        `surrounding text: ${rgbToHex(context.textColor)} rgb(${context.textColor.join(", ")}), ` +
        `ratio: ${ratio.toFixed(2)}:1`,
      fix: {
        type: "suggest",
        suggestion:
          "Add text-decoration: underline to the link, or add a visible border-bottom. If relying on color contrast alone, ensure at least 3:1 ratio between the link color and surrounding text color.",
      },
    };
  },
});
