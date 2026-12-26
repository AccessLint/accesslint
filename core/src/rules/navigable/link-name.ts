import { createViolation } from "../define-rule";
import type { Rule, Violation } from "../types";
import { getAccessibleName, isAriaHidden, isComputedHidden } from "../utils/aria";
import { composedChildren } from "../utils/dom";

function* links(doc: Document, selector: string): Generator<Element> {
  if (!doc.documentElement) return;
  const stack: Element[] = [doc.documentElement];
  while (stack.length) {
    const el = stack.pop()!;
    if (el.matches(selector)) yield el;
    if ((el.shadowRoot || el.localName === "slot") && isComputedHidden(el)) continue;
    const children = composedChildren(el);
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if (child.nodeType === Node.ELEMENT_NODE) stack.push(child as Element);
    }
  }
}

function getLinkContext(el: Element): string | undefined {
  const parts: string[] = [];

  // Include href
  const href = el.getAttribute("href");
  if (href) parts.push(`href: ${href}`);

  // Check for nearby heading or label
  const parent = el.parentElement;
  if (parent) {
    const heading = parent.closest("h1, h2, h3, h4, h5, h6");
    if (heading?.textContent?.trim()) {
      parts.push(`Nearby heading: ${heading.textContent.trim().slice(0, 80)}`);
    } else {
      const text = parent.textContent?.trim().slice(0, 100);
      if (text) parts.push(`Parent text: ${text}`);
    }
  }

  return parts.length > 0 ? parts.join("\n") : undefined;
}

function isVisibleLink(link: Element): boolean {
  if (isAriaHidden(link)) return false;
  const visibilityTarget = link instanceof HTMLAreaElement ? link.parentElement : link;
  return !visibilityTarget || !isComputedHidden(visibilityTarget);
}

export const linkName: Rule = {
  id: "navigable/link-name",
  category: "navigable",
  actRuleIds: ["c487ae"],
  wcag: ["2.4.4", "4.1.2"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the link in context to understand its destination, then write descriptive link text.",
  description: "Links must have discernible text via content, aria-label, or aria-labelledby.",
  guidance:
    "Screen reader users need to know where a link goes. Add descriptive text content, aria-label, or use aria-labelledby. For image links, ensure the image has alt text describing the link destination. Avoid generic text like 'click here' or 'read more'—link text should make sense out of context.",
  applicable(doc) {
    for (const el of links(doc, "a[href], area[href]")) {
      const role = el.getAttribute("role");
      if (!role || role === "link") return true;
    }
    return false;
  },
  run(doc, options) {
    const violations: Violation[] = [];
    for (const link of links(doc, 'a[href], area[href], [role="link"]')) {
      if (!isVisibleLink(link)) continue;
      // Skip shadow DOM elements — name resolution can't reliably cross shadow boundaries
      if (options?.includeShadowDom === false && link.getRootNode() instanceof ShadowRoot) continue;
      if (getAccessibleName(link)) continue;

      violations.push(
        createViolation(linkName.id, link, {
          element: link,
          impact: "serious",
          message: "Link has no discernible text.",
          context: getLinkContext(link),
          fix: { type: "add-text-content" },
        }),
      );
    }
    return violations;
  },
};
