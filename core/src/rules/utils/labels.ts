import { auditCache } from "./audit-cache";
import { escapeAttrVal } from "./selector";

const labelIndexes = auditCache<Document, Map<string, HTMLLabelElement[]>>();

export function labelsById(doc: Document): ReadonlyMap<string, HTMLLabelElement[]> {
  const indexes = labelIndexes();
  const cached = indexes?.get(doc);
  if (cached) return cached;

  const index = new Map<string, HTMLLabelElement[]>();
  for (const label of doc.querySelectorAll<HTMLLabelElement>("label[for]")) {
    const id = label.getAttribute("for");
    if (!id) continue;
    const labels = index.get(id);
    if (labels) labels.push(label);
    else index.set(id, [label]);
  }
  indexes?.set(doc, index);
  return index;
}

export function explicitLabels(doc: Document, id: string): ArrayLike<HTMLLabelElement> {
  if (!id) return [];
  if (labelIndexes()) return labelsById(doc).get(id) ?? [];
  return doc.querySelectorAll<HTMLLabelElement>(`label[for="${escapeAttrVal(id)}"]`);
}

export function findExplicitLabel(el: Element): HTMLLabelElement | null {
  return explicitLabels(el.ownerDocument, el.id)[0] ?? null;
}
