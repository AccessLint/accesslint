import type { Rule } from "../types";
import { getSelector, getHtmlSnippet } from "../utils/selector";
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
    let cur: Element | null = node.parentElement;
    let insideLink = false;
    while (cur && cur !== block) {
      if (cur.tagName === "A") {
        insideLink = true;
        break;
      }
      cur = cur.parentElement;
    }
    if (insideLink || !node.parentElement || !isRenderedText(node.parentElement)) continue;
    nonLinkText += node.data;
    textColor ??= renderedTextColor(node.parentElement);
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

function fontWeight(w: string): number {
  return w === "bold" ? 700 : w === "normal" ? 400 : parseInt(w) || 400;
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

export const linkInTextBlock: Rule = {
  id: "distinguishable/link-in-text-block",
  category: "distinguishable",
  wcag: ["1.4.1"],
  level: "A",
  fixability: "visual",
  browserHint:
    "Screenshot the text block to see how the link blends with surrounding text, then verify your fix (e.g., underline or border) makes the link visually distinct.",
  description: "Links within text blocks must be distinguishable by more than color alone.",
  guidance:
    "Users who cannot perceive color differences need other visual cues to identify links. Links in text should have underlines or other non-color indicators. If using color alone, ensure 3:1 contrast with surrounding text AND provide additional indication on focus/hover.",
  run(doc) {
    const violations = [];

    for (const link of doc.querySelectorAll("a[href]")) {
      if (
        link.closest(
          'nav, footer, aside, [role="navigation"], [role="contentinfo"], [role="complementary"]',
        )
      )
        continue;
      if (link.closest('header, [role="banner"]') && !link.closest('p, [role="paragraph"]'))
        continue;

      const linkStyle = getCachedComputedStyle(link);
      if (!INLINE_DISPLAYS.has(linkStyle.display || "inline")) continue;

      const textElement = getLinkTextElement(link);
      if (!textElement) continue;
      const ctx = getTextBlockContext(link);
      if (!ctx) continue;

      // --- Non-color visual distinction ---
      const blockStyle = getCachedComputedStyle(ctx.block);
      const parentDeco = blockStyle.textDecorationLine || blockStyle.textDecoration || "";

      if (hasDistinctDecoration(linkStyle, parentDeco)) continue;

      const bw = parseFloat(linkStyle.borderBottomWidth) || 0;
      if (
        bw > 0 &&
        linkStyle.borderBottomStyle !== "none" &&
        linkStyle.borderBottomStyle !== "hidden"
      )
        continue;

      const textStyle = getCachedComputedStyle(textElement);
      if (Math.abs(fontWeight(textStyle.fontWeight) - fontWeight(blockStyle.fontWeight)) >= 300)
        continue;
      if (textStyle.fontStyle !== blockStyle.fontStyle) continue;

      const linkSize = parseFloat(textStyle.fontSize) || 16;
      const parentSize = parseFloat(blockStyle.fontSize) || 16;
      if (parentSize > 0 && linkSize / parentSize >= 1.2) continue;

      // Check descendants (e.g. inner <span> with underline or bold)
      let descendantDistinct = false;
      for (const desc of link.querySelectorAll("*")) {
        if (isHiddenByStyle(desc)) continue;
        const ds = getCachedComputedStyle(desc);
        if (
          hasDistinctDecoration(ds, parentDeco) ||
          Math.abs(fontWeight(ds.fontWeight) - fontWeight(blockStyle.fontWeight)) >= 300
        ) {
          descendantDistinct = true;
          break;
        }
      }
      if (descendantDistinct) continue;

      // --- Color contrast with surrounding text ---
      const linkColor = renderedTextColor(textElement);
      if (!linkColor) continue;

      const linkLum = getLuminance(...linkColor);
      const textLum = getLuminance(...ctx.textColor);
      const ratio = getContrastRatio(linkLum, textLum);

      if (ratio < 1.1 || ratio >= 3) continue;

      violations.push({
        ruleId: "distinguishable/link-in-text-block",
        selector: getSelector(link),
        html: getHtmlSnippet(link),
        impact: "serious" as const,
        message:
          "Link in text block is not visually distinguishable from surrounding text. Add a non-color visual indicator such as an underline or border.",
        context:
          `link color: ${rgbToHex(linkColor)} rgb(${linkColor.join(", ")}), ` +
          `surrounding text: ${rgbToHex(ctx.textColor)} rgb(${ctx.textColor.join(", ")}), ` +
          `ratio: ${ratio.toFixed(2)}:1`,
        fix: {
          type: "suggest",
          suggestion:
            "Add text-decoration: underline to the link, or add a visible border-bottom. If relying on color contrast alone, ensure at least 3:1 ratio between the link color and surrounding text color.",
        } as const,
      });
    }

    return violations;
  },
};
