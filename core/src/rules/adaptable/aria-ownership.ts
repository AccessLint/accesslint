export function* ownedElements(owner: Element): Generator<Element> {
  const ids = owner.getAttribute("aria-owns")?.split(/\s+/) ?? [];
  for (const id of ids) {
    const element = owner.ownerDocument.getElementById(id);
    if (element) yield element;
  }
}
