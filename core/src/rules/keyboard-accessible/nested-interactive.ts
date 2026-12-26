import type { Rule } from "../types";
import { createViolation, resumable } from "../define-rule";
import { isAriaHidden } from "../utils/aria";

// Elements that are natively interactive (for nesting checks).
// Excludes label (wrapping inputs in <label> is standard HTML),
// details (naturally contains interactive children like <summary>),
// iframe/embed (embedded content containers, not interactive controls).
const INTERACTIVE_ELEMENTS = new Set([
  "a",
  "audio",
  "button",
  "img",
  "input",
  "select",
  "textarea",
  "video",
]);

// Roles that are interactive
const INTERACTIVE_ROLES = new Set([
  "button",
  "checkbox",
  "combobox",
  "gridcell",
  "link",
  "listbox",
  "menu",
  "menubar",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "progressbar",
  "radio",
  "scrollbar",
  "searchbox",
  "slider",
  "spinbutton",
  "switch",
  "tab",
  "tabpanel",
  "textbox",
  "treeitem",
]);

// Composite widgets that are expected to own interactive child roles
const COMPOSITE_OWNED_ROLES: Record<string, Set<string>> = {
  grid: new Set(["gridcell", "row", "columnheader", "rowheader"]),
  listbox: new Set(["option"]),
  menu: new Set(["menuitem", "menuitemcheckbox", "menuitemradio"]),
  menubar: new Set(["menuitem", "menuitemcheckbox", "menuitemradio"]),
  radiogroup: new Set(["radio"]),
  tablist: new Set(["tab"]),
  tree: new Set(["treeitem"]),
  treegrid: new Set(["gridcell", "row", "columnheader", "rowheader", "treeitem"]),
};

export function isInteractiveRole(role: string): boolean {
  return INTERACTIVE_ROLES.has(role) || Object.hasOwn(COMPOSITE_OWNED_ROLES, role);
}

/** True when child's explicit role is expected inside parent's composite widget role. */
function isAllowedNesting(parent: Element, child: Element): boolean {
  const parentRole = parent.getAttribute("role")?.toLowerCase();
  const childRole = child.getAttribute("role")?.toLowerCase();
  if (!parentRole || !childRole) return false;
  return COMPOSITE_OWNED_ROLES[parentRole]?.has(childRole) ?? false;
}

function isInteractive(el: Element): boolean {
  const tagName = el.tagName.toLowerCase();

  // Check for interactive elements
  if (INTERACTIVE_ELEMENTS.has(tagName)) {
    // Some elements need href or not disabled
    if (tagName === "a" && !el.hasAttribute("href")) return false;
    if (tagName === "audio" || tagName === "video") {
      return el.hasAttribute("controls");
    }
    if (tagName === "img" && !el.hasAttribute("usemap")) return false;
    if (tagName === "input" && (el as HTMLInputElement).type === "hidden") return false;
    return !(el as HTMLButtonElement | HTMLInputElement).disabled;
  }

  // Check for explicit interactive role
  const role = el.getAttribute("role")?.toLowerCase();
  if (role && INTERACTIVE_ROLES.has(role)) return true;

  // Check for tabindex making it focusable
  const tabindex = el.getAttribute("tabindex");
  if (tabindex !== null && tabindex !== "-1") return true;

  // Check for contenteditable
  return el.getAttribute("contenteditable") === "true";
}

/**
 * True when an element is a "container interactive" — an element where
 * nesting another interactive control inside causes a11y problems.
 * Only native <a[href]> and <button> create this issue in practice.
 * Divs/spans with tabindex or ARIA roles are containers, not controls
 * where nesting is problematic.
 */
function isInteractiveContainer(el: Element): boolean {
  const tagName = el.tagName.toLowerCase();
  if (tagName === "a" && el.hasAttribute("href")) return true;
  if (tagName === "button" && !(el as HTMLButtonElement).disabled) return true;
  return false;
}

function* nestedControls(doc: Document, shouldPause: () => boolean) {
  const violations = [];
  const root = doc.body ?? (doc as unknown as ShadowRoot);
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  const containers: Element[] = [];
  let visited = 0;

  // Process body itself, then walk
  for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
    if (++visited % 16 === 0 && shouldPause()) yield;
    const child = node as Element;
    if (isAriaHidden(child) || !isInteractive(child)) continue;

    // Pop ancestors that no longer contain the current node
    let parent = containers.at(-1);
    while (parent && !parent.contains(child)) {
      containers.pop();
      parent = containers.at(-1);
    }
    if (parent && !isAllowedNesting(parent, child)) {
      violations.push(
        createViolation(nestedInteractive.id, child, {
          impact: "serious",
          message: `Interactive element <${child.tagName.toLowerCase()}> is nested inside <${parent.tagName.toLowerCase()}>.`,
          fix: {
            type: "suggest",
            suggestion:
              "Move the nested interactive element outside its interactive parent so they are siblings instead of nested",
          },
        }),
      );
      if (shouldPause()) yield;
    }

    // Only push as ancestor if it's a container where nesting is problematic
    if (isInteractiveContainer(child)) containers.push(child);
  }
  return violations;
}

export const nestedInteractive: Rule = {
  id: "keyboard-accessible/nested-interactive",
  category: "keyboard-accessible",
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "Interactive controls must not be nested inside each other.",
  guidance:
    "Nesting interactive elements (like a button inside a link, or a link inside a button) creates unpredictable behavior and confuses assistive technologies. The browser may remove the inner element from the accessibility tree. Restructure the HTML so interactive elements are siblings, not nested. If you need a clickable card, use CSS and JavaScript rather than nesting.",
  run: resumable(nestedControls),
};
