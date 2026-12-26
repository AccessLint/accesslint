export function getWindow(node: Node): (Window & typeof globalThis) | null {
  return (node.ownerDocument?.defaultView as (Window & typeof globalThis) | null) ?? null;
}

export function composedChildren(
  node: Element | ShadowRoot | Document,
): NodeListOf<ChildNode> | Node[] {
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element;
    if (el.shadowRoot) return el.shadowRoot.childNodes;
    if (el.localName === "slot") {
      const assigned = (el as HTMLSlotElement).assignedNodes?.();
      if (assigned?.length) return assigned;
    }
  }
  return node.childNodes;
}

export function composedParent(node: Element | Text): Element | null {
  return (
    node.assignedSlot ??
    node.parentElement ??
    (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null)
  );
}
