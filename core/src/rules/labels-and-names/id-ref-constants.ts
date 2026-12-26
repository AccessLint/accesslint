import { explicitLabels, labelsById } from "../utils/labels";

export const ARIA_ID_ATTRS = [
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-owns",
  "aria-flowto",
];

const ARIA_ID_SELECTOR = ARIA_ID_ATTRS.map((attribute) => `[${attribute}]`).join(", ");

/**
 * Collect all IDs referenced by ARIA attributes and `label[for]` in the document.
 */
export function collectActiveIdRefs(doc: Document): Set<string> {
  const activeRefs = new Set<string>();

  for (const el of doc.querySelectorAll(ARIA_ID_SELECTOR)) {
    for (const attribute of ARIA_ID_ATTRS) {
      const value = el.getAttribute(attribute)?.trim();
      if (!value) continue;
      for (const id of value.split(/\s+/)) activeRefs.add(id);
    }
  }

  for (const target of labelsById(doc).keys()) {
    const id = target.trim();
    if (id) activeRefs.add(id);
  }

  return activeRefs;
}

// Find which element references this ID
export function getReferenceAttribute(doc: Document, id: string): string | undefined {
  const escapedId = CSS.escape(id);
  const selector = ARIA_ID_ATTRS.map((attribute) => `[${attribute}~="${escapedId}"]`).join(", ");
  const reference = doc.querySelector(selector);
  if (reference) {
    return ARIA_ID_ATTRS.find((attribute) =>
      reference.getAttribute(attribute)?.split(/\s+/).includes(id),
    );
  }
  if (explicitLabels(doc, id).length) return "label[for]";
}
