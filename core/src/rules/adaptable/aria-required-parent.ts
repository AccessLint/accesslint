import type { Rule } from "../types";
import { checkElements, resumable } from "../define-rule";
import { isAriaHidden, getComputedRole } from "../utils/aria";
import { ownedElements } from "./aria-ownership";

// Role to required parent role mapping
const REQUIRED_PARENT: Record<string, string[]> = {
  caption: ["figure", "table", "grid", "treegrid"],
  cell: ["row"],
  columnheader: ["row"],
  gridcell: ["row"],
  listitem: ["list", "group"],
  menuitem: ["menu", "menubar", "group"],
  menuitemcheckbox: ["menu", "menubar", "group"],
  menuitemradio: ["menu", "menubar", "group"],
  option: ["listbox", "group"],
  row: ["table", "grid", "treegrid", "rowgroup"],
  rowgroup: ["table", "grid", "treegrid"],
  rowheader: ["row"],
  tab: ["tablist"],
  treeitem: ["tree", "group"],
};

function collectOwnerRoles(doc: Document): Map<Element, string> {
  const roles = new Map<Element, string>();
  for (const owner of doc.querySelectorAll("[aria-owns]")) {
    const role = getComputedRole(owner);
    if (!role || isAriaHidden(owner)) continue;
    for (const owned of ownedElements(owner)) {
      if (!owned.contains(owner)) roles.set(owned, role);
    }
  }
  return roles;
}

function hasRequiredParent(el: Element, required: string[], ownerRole?: string): boolean {
  if (ownerRole && required.includes(ownerRole)) return true;

  // Walk up the DOM to find a required parent
  let ancestor = el.parentElement;
  while (ancestor && ancestor !== el.ownerDocument.documentElement) {
    const role = getComputedRole(ancestor);
    if (role && required.includes(role)) return true;
    ancestor = ancestor.parentElement;
  }
  return false;
}

export const ariaRequiredParent: Rule = {
  id: "adaptable/aria-required-parent",
  category: "adaptable",
  actRuleIds: ["ff89c9"],
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  description: "Certain ARIA roles must be contained within specific parent roles.",
  guidance:
    "Some ARIA roles represent items that must exist within specific container roles. For example, a listitem must be within a list, a tab must be within a tablist. Wrap the element in the appropriate parent, or use native HTML elements that provide this structure (e.g., <li> inside <ul>).",
  run: resumable(function* (doc, shouldPause, options) {
    const ownerRoles = collectOwnerRoles(doc);
    return yield* checkElements(doc, ariaRequiredParent.id, shouldPause, options, {
      selector: "[role]",
      check(el) {
        const role = el.getAttribute("role")?.trim().toLowerCase();
        if (!role || !(role in REQUIRED_PARENT)) return;

        const required = REQUIRED_PARENT[role];
        if (hasRequiredParent(el, required, ownerRoles.get(el))) return;

        return {
          impact: "critical",
          message: `Role "${role}" must be contained within: ${required.join(", ")}.`,
        };
      },
    });
  }),
};
