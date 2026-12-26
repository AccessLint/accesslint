import { defineElementRule } from "../define-rule";
import { getComputedRole, isAriaHidden } from "../utils/aria";
import { ownedElements } from "./aria-ownership";

// Role to required children roles mapping
const REQUIRED_CHILDREN: Record<string, string[][]> = {
  // Each array is an OR group - at least one of each inner array must be present
  combobox: [["listbox", "tree", "grid", "dialog", "textbox"]], // Must own/contain one of these
  feed: [["article"]],
  grid: [["row", "rowgroup"]],
  list: [["listitem", "group"]],
  listbox: [["option", "group"]],
  menu: [["menuitem", "menuitemcheckbox", "menuitemradio", "group", "menu", "separator"]],
  menubar: [["menuitem", "menuitemcheckbox", "menuitemradio", "group", "menu", "separator"]],
  radiogroup: [["radio"]],
  row: [["cell", "columnheader", "gridcell", "rowheader"]],
  rowgroup: [["row"]],
  table: [["row", "rowgroup"]],
  tablist: [["tab"]],
  tree: [["treeitem", "group"]],
  treegrid: [["row", "rowgroup"]],
};

// Roles where an empty container is "needs review" rather than a violation.
// axe-core skips these when the element has no children at all — common in
// dynamically rendered pages captured before content loads.
const REVIEW_EMPTY_ROLES = new Set([
  "doc-bibliography",
  "doc-endnotes",
  "grid",
  "group",
  "list",
  "listbox",
  "rowgroup",
  "table",
  "tablist",
  "tree",
  "treegrid",
]);

function requiresOwnedPopup(el: Element): boolean {
  // Collapsed combobox doesn't need a visible popup child
  if (el.getAttribute("aria-expanded") !== "true") return false;
  // <input role="combobox"> implicitly satisfies the textbox requirement
  const tag = el.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea") return false;
  return el.hasAttribute("aria-owns") && !el.hasAttribute("aria-controls");
}

function* childElements(el: Element): Generator<Element> {
  // Direct children
  yield* el.querySelectorAll("*");
  // aria-owns children
  yield* ownedElements(el);
}

/** "pass" = has required children, "fail" = has children but missing required, "empty" = no children at all */
function checkRequiredChildren(el: Element, requiredGroups: string[][]): "pass" | "fail" | "empty" {
  const roles = new Set<string>();
  let hasChildren = false;
  for (const child of childElements(el)) {
    if (isAriaHidden(child)) continue;
    hasChildren = true;
    const role = getComputedRole(child);
    if (role) roles.add(role);
  }
  if (!hasChildren) return "empty";

  // Check each required group - must have at least one from each group
  const satisfiesAll = requiredGroups.every((group) => group.some((role) => roles.has(role)));
  return satisfiesAll ? "pass" : "fail";
}

export const ariaRequiredChildren = defineElementRule({
  id: "adaptable/aria-required-children",
  actRuleIds: ["bc4a75"],
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  description: "Certain ARIA roles require specific child roles to be present.",
  guidance:
    "Some ARIA roles represent containers that must contain specific child roles for proper semantics. For example, a list must contain listitems, a menu must contain menuitems. Add the required child elements with appropriate roles, or use native HTML elements that provide these semantics implicitly (e.g., <ul> with <li>).",
  selector: "[role]",
  check(el) {
    const role = el.getAttribute("role")?.trim().toLowerCase();
    if (!role || !(role in REQUIRED_CHILDREN)) return;

    // aria-busy="true" — children may be temporarily missing (ARIA 1.2)
    if (el.getAttribute("aria-busy") === "true") return;

    // Combobox exceptions
    if (role === "combobox" && !requiresOwnedPopup(el)) return;

    const required = REQUIRED_CHILDREN[role];
    const result = checkRequiredChildren(el, required);
    if (result === "pass") return;

    // Empty containers for reviewEmpty roles are "needs review", not violations
    if (result === "empty" && REVIEW_EMPTY_ROLES.has(role)) return;

    const requiredRoles = required.map((group) => group.join(" or ")).join(", ");
    return {
      impact: "critical",
      message: `Role "${role}" requires children with role: ${requiredRoles}.`,
    };
  },
});
