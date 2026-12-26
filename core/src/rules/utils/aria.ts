import { auditCache, clearAuditCache } from "./audit-cache";
import { findExplicitLabel } from "./labels";
import { isVisuallyHidden } from "./visibility";
import { getCachedComputedStyle } from "./color";
import { composedChildren, getWindow } from "./dom";

// ---------------------------------------------------------------------------
// Focusable element selector
// ---------------------------------------------------------------------------

/** Elements that are natively focusable (comprehensive list). */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
  "audio[controls]",
  "video[controls]",
  '[contenteditable]:not([contenteditable="false"])',
  "details > summary:first-of-type",
  "iframe",
  "object",
  "embed",
  "area[href]",
].join(", ");

// ---------------------------------------------------------------------------
// Computed role
// ---------------------------------------------------------------------------

const computedRoleCache = auditCache<Element, string | null>({ standalone: true });

export function clearComputedRoleCache(): void {
  clearAuditCache(computedRoleCache);
}

/**
 * Return the implicit ARIA role for a native HTML element, or null if
 * the element does not map to any role.  Follows the ARIA in HTML spec:
 * https://www.w3.org/TR/html-aria/#docconformance
 */
export function getImplicitRole(el: Element): string | null {
  const tagName = el.tagName.toLowerCase();
  const type = el.getAttribute("type")?.toLowerCase();

  switch (tagName) {
    case "a":
      return el.hasAttribute("href") ? "link" : null;
    case "area":
      return el.hasAttribute("href") ? "link" : null;
    case "article":
      return "article";
    case "aside":
      return "complementary";
    case "button":
      return "button";
    case "datalist":
      return "listbox";
    case "details":
      return "group";
    case "dialog":
      return "dialog";
    case "fieldset":
      return "group";
    case "figure":
      return "figure";
    case "footer":
      return el.closest("article, aside, main, nav, section") ? null : "contentinfo";
    case "form":
      return "form";
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6":
      return "heading";
    case "header":
      return el.closest("article, aside, main, nav, section") ? null : "banner";
    case "hr":
      return "separator";
    case "img":
      return el.getAttribute("alt") === "" ? "presentation" : "img";
    case "input":
      switch (type) {
        case "button":
        case "image":
        case "reset":
        case "submit":
          return "button";
        case "checkbox":
          return "checkbox";
        case "email":
        case "tel":
        case "text":
        case "url":
        case null:
        case undefined:
          return "textbox";
        case "number":
          return "spinbutton";
        case "radio":
          return "radio";
        case "range":
          return "slider";
        case "search":
          return "searchbox";
        default:
          return "textbox";
      }
    case "li":
      return el.closest("ul, ol, menu") ? "listitem" : null;
    case "main":
      return "main";
    case "math":
      return "math";
    case "menu":
      return "list";
    case "meter":
      return "meter";
    case "nav":
      return "navigation";
    case "ol":
    case "ul":
      return "list";
    case "optgroup":
      return "group";
    case "option":
      return "option";
    case "output":
      return "status";
    case "progress":
      return "progressbar";
    case "section":
      return el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby") ? "region" : null;
    case "select":
      return el.hasAttribute("multiple") || (el as HTMLSelectElement).size > 1
        ? "listbox"
        : "combobox";
    case "summary":
      return "button";
    case "table":
      return "table";
    case "tbody":
    case "tfoot":
    case "thead":
      return "rowgroup";
    case "td":
      return "cell";
    case "textarea":
      return "textbox";
    case "th":
      return "columnheader";
    case "tr":
      return "row";
    default:
      return null;
  }
}

/**
 * Return the computed ARIA role for an element: the explicit `role`
 * attribute if present, otherwise the implicit role derived from the
 * HTML tag name and attributes.  Results are cached per-audit via a
 * WeakMap (call `clearComputedRoleCache()` between audits).
 */
export function getComputedRole(el: Element): string | null {
  const cache = computedRoleCache();
  const cached = cache.get(el);
  if (cached !== undefined) return cached;

  const explicit = el.getAttribute("role")?.trim().toLowerCase() || null;
  const result = explicit || getImplicitRole(el);

  cache.set(el, result);
  return result;
}

// ---------------------------------------------------------------------------
// Accessible name
// ---------------------------------------------------------------------------

const accessibleNameCache = auditCache<Element, string>({ standalone: true });

export function clearAccessibleNameCache(): void {
  clearAuditCache(accessibleNameCache);
}

export function getAccessibleName(el: Element): string {
  const cache = accessibleNameCache();
  const cached = cache.get(el);
  if (cached !== undefined) return cached;
  const result = _computeAccessibleName(el);
  cache.set(el, result);
  return result;
}

export function getLabelledByText(el: Element): string {
  const ids = el.getAttribute("aria-labelledby")?.trim();
  if (!ids) return "";

  const root = el.getRootNode();
  const scope = root instanceof ShadowRoot ? root : el.ownerDocument;
  const names: string[] = [];
  for (const id of ids.split(/\s+/)) {
    const ref = scope.getElementById(id);
    if (!ref) continue;
    const name =
      ref.getAttribute("aria-label")?.trim() ||
      (ref.matches('img, area, input[type="image"]') && ref.getAttribute("alt")?.trim()) ||
      collectAccessibleText(ref, { includeHidden: isComputedHidden(ref) }).trim() ||
      (ref !== el && ref.getAttribute("title")?.trim());
    if (name) names.push(name);
  }
  return names.join(" ");
}

function _computeAccessibleName(el: Element): string {
  const role = getComputedRole(el);
  if (role === "dialog" || role === "alertdialog") return getExplicitAccessibleName(el);

  // aria-labelledby
  const labelledBy = getLabelledByText(el);
  if (labelledBy) return labelledBy;

  // aria-label
  const ariaLabel = el.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;

  // For inputs, check <label>
  if (
    el instanceof HTMLButtonElement ||
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    if (el.id) {
      const label = findExplicitLabel(el);
      const labelText = label ? getAccessibleTextContent(label).trim() : "";
      if (labelText) return labelText;
    }
    const parentLabel = el.closest("label");
    const parentLabelText = parentLabel ? getAccessibleTextContent(parentLabel).trim() : "";
    if (parentLabelText) return parentLabelText;
  }

  // alt for images, area elements, and input[type="image"]
  if (el instanceof HTMLImageElement && el.hasAttribute("alt")) return el.alt.trim();
  if (el instanceof HTMLAreaElement || (el instanceof HTMLInputElement && el.type === "image")) {
    const alt = el.alt?.trim();
    if (alt) return alt;
  }

  if (el instanceof HTMLInputElement && ["button", "submit", "reset"].includes(el.type)) {
    const value = el.value.trim();
    if (value) return value;
  }

  // title
  const title = el.getAttribute("title")?.trim() ?? "";
  const tagName = el.tagName.toLowerCase();
  if (role === "img") {
    const svgTitle =
      tagName === "svg" ? el.querySelector(":scope > title")?.textContent?.trim() : "";
    return svgTitle || title;
  }

  if (tagName === "button" || role === "button") {
    return getAccessibleTextContent(el).trim() || title;
  }

  if (title) return title;

  // placeholder as fallback for form controls (browsers expose it as name)
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const placeholder = el.getAttribute("placeholder")?.trim();
    if (placeholder) return placeholder;
  }

  // fieldset: name from <legend>
  if (tagName === "fieldset") {
    const legend = el.querySelector(":scope > legend");
    if (legend) {
      const legendText = getAccessibleTextContent(legend).trim();
      if (legendText) return legendText;
    }
  }

  // table: name from <caption>
  if (tagName === "table") {
    const caption = el.querySelector(":scope > caption");
    if (caption) {
      const captionText = getAccessibleTextContent(caption).trim();
      if (captionText) return captionText;
    }
  }

  // text content for non-input elements
  if (!(el instanceof HTMLInputElement)) {
    const text = getAccessibleTextContent(el).trim();
    if (text) return text;
  }

  return "";
}

const VALID_ARIA_ROLES = new Set([
  "alert",
  "alertdialog",
  "application",
  "article",
  "banner",
  "blockquote",
  "button",
  "caption",
  "cell",
  "checkbox",
  "code",
  "columnheader",
  "combobox",
  "complementary",
  "contentinfo",
  "definition",
  "deletion",
  "dialog",
  "directory",
  "document",
  "emphasis",
  "feed",
  "figure",
  "form",
  "generic",
  "grid",
  "gridcell",
  "group",
  "heading",
  "img",
  "insertion",
  "link",
  "list",
  "listbox",
  "listitem",
  "log",
  "main",
  "marquee",
  "math",
  "menu",
  "menubar",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "meter",
  "navigation",
  "none",
  "note",
  "option",
  "paragraph",
  "presentation",
  "progressbar",
  "radio",
  "radiogroup",
  "region",
  "row",
  "rowgroup",
  "rowheader",
  "scrollbar",
  "search",
  "searchbox",
  "separator",
  "slider",
  "spinbutton",
  "status",
  "strong",
  "subscript",
  "superscript",
  "switch",
  "tab",
  "table",
  "tablist",
  "tabpanel",
  "term",
  "textbox",
  "time",
  "timer",
  "toolbar",
  "tooltip",
  "tree",
  "treegrid",
  "treeitem",
]);

export function isValidRole(role: string): boolean {
  // Strip Unicode curly quotes that some CMSes inject into role values
  const cleaned = role
    .trim()
    .toLowerCase()
    .replace(/[\u201C\u201D\u2018\u2019\u00AB\u00BB]/g, "");
  return VALID_ARIA_ROLES.has(cleaned);
}

export const GLOBAL_ARIA_ATTRS = new Set([
  "aria-atomic",
  "aria-braillelabel",
  "aria-brailleroledescription",
  "aria-busy",
  "aria-controls",
  "aria-current",
  "aria-describedby",
  "aria-details",
  "aria-disabled",
  "aria-dropeffect",
  "aria-errormessage",
  "aria-flowto",
  "aria-grabbed",
  "aria-haspopup",
  "aria-hidden",
  "aria-invalid",
  "aria-keyshortcuts",
  "aria-label",
  "aria-labelledby",
  "aria-live",
  "aria-owns",
  "aria-relevant",
  "aria-roledescription",
]);

const computedHiddenCache = auditCache<Element, boolean>();

export function isValidAriaAttribute(attr: string): boolean {
  return GLOBAL_ARIA_ATTRS.has(attr) || attr.startsWith("aria-");
}

/**
 * Check if an element or any ancestor is hidden via computed styles
 * (display:none, visibility:hidden) or aria-hidden. This catches stylesheet-
 * applied hiding that isAriaHidden misses (which only checks inline styles).
 */
export function isComputedHidden(el: Element): boolean {
  const cache = computedHiddenCache();
  let current: Element | null = el;
  let hidden = false;
  while (current) {
    const cached = cache?.get(current);
    if (cached !== undefined) {
      hidden = cached;
      break;
    }
    if (isRemovedFromA11yTree(current)) {
      cache?.set(current, true);
      hidden = true;
      break;
    }
    current = current.parentElement;
  }
  if (cache) {
    for (let node: Element | null = el; node && node !== current; node = node.parentElement) {
      cache.set(node, hidden);
    }
  }
  return hidden;
}

const ariaHiddenCache = auditCache<Element, boolean>({ standalone: true });

const modalDialogCache = auditCache<Document, Element | null>({ standalone: true });

export function clearAriaHiddenCache(): void {
  clearAuditCache(modalDialogCache);
  clearAuditCache(ariaHiddenCache);
  clearAuditCache(computedHiddenCache);
}

export function isInert(el: Element): boolean {
  const doc = el.ownerDocument;
  const modalDialogs = modalDialogCache();
  let modal = modalDialogs.get(doc);
  if (modal === undefined) {
    modal = null;
    if (doc.defaultView?.CSS?.supports?.("selector(:modal)")) {
      const dialogs = doc.querySelectorAll("dialog:modal");
      modal =
        dialogs.length === 1 ? dialogs[0] : (doc.activeElement?.closest("dialog:modal") ?? null);
    }
    modalDialogs.set(doc, modal);
  }
  if (modal && !modal.contains(el)) return true;
  const inert = el.closest("[inert]");
  return !!inert && (!modal || modal.contains(inert));
}

export function isHiddenForAria(el: Element): boolean {
  if (isAriaHidden(el) || isInert(el)) return true;
  if (
    !el.ownerDocument.defaultView ||
    !el.checkVisibility ||
    getCachedComputedStyle(el).display === "contents"
  ) {
    return isComputedHidden(el);
  }
  return !el.checkVisibility({ visibilityProperty: true });
}

export function isAriaHidden(el: Element): boolean {
  const cache = ariaHiddenCache();
  const cached = cache.get(el);
  if (cached !== undefined) return cached;

  let result: boolean;
  if (el.getAttribute("aria-hidden") === "true") {
    result = true;
  } else if (el instanceof HTMLElement && (el.hidden || el.style.display === "none")) {
    result = true;
  } else if (el.parentElement) {
    result = isAriaHidden(el.parentElement);
  } else {
    result = false;
  }

  cache.set(el, result);
  return result;
}

/**
 * Check if an element is removed from the accessibility tree
 * (aria-hidden="true", hidden attribute, or display:none).
 */
function isRemovedFromA11yTree(el: Element): boolean {
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (el instanceof HTMLElement && el.hidden) return true;
  const win = el.ownerDocument?.defaultView;
  if (win && typeof win.getComputedStyle === "function") {
    const style = win.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return true;
  } else if (el instanceof HTMLElement && el.style.display === "none") {
    return true;
  }
  return false;
}

/**
 * Get text content from an element, excluding descendants
 * removed from the accessibility tree.
 */
export function getAccessibleTextContent(el: Element): string {
  return collectAccessibleText(el);
}

function collectAccessibleText(el: Element, reference?: { includeHidden: boolean }): string {
  let text = "";
  for (const node of composedChildren(el)) {
    if (node.nodeType === 3 /* TEXT_NODE */) {
      text += node.textContent ?? "";
    } else if (node.nodeType === 1 /* ELEMENT_NODE */) {
      const child = node as Element;
      if (child.localName === "noscript") continue;
      if (reference?.includeHidden || !isRemovedFromA11yTree(child)) {
        const tagName = child.tagName?.toLowerCase();
        const labelledBy = reference ? "" : getLabelledByText(child);
        if (labelledBy) {
          text += labelledBy;
        } else if (tagName === "img" || tagName === "area") {
          // Images/areas contribute their accessible name:
          // aria-labelledby > aria-label > alt > title
          text +=
            child.getAttribute("aria-label")?.trim() ||
            (child.getAttribute("alt") ?? child.getAttribute("title")?.trim() ?? "");
        } else if (tagName === "svg") {
          // SVGs contribute their aria-label or <title> child text
          const svgLabel = child.getAttribute("aria-label")?.trim();
          if (svgLabel) {
            text += svgLabel;
          } else {
            const title = child.querySelector("title");
            if (title) text += title.textContent ?? "";
          }
        } else if (child.getAttribute("role") === "img") {
          text +=
            child.getAttribute("aria-label")?.trim() || child.getAttribute("title")?.trim() || "";
        } else if (child.getAttribute("aria-label")?.trim()) {
          // Elements with aria-label contribute their label (e.g. role="img")
          text += child.getAttribute("aria-label")!.trim();
        } else {
          text += collectAccessibleText(child, reference);
        }
      }
    }
  }
  return text;
}

// ---------------------------------------------------------------------------
// Visible text extraction
// ---------------------------------------------------------------------------

/**
 * True when CSS keeps this element off the screen. Inline styles answer on a
 * parsed-only DOM; a class that hides the element needs a computed style, and
 * that only exists once the document has a view. Popup and tooltip duplicates
 * are hidden by class far more often than by an inline style, and counting
 * their text as visible makes a control look like it says something twice.
 */
function isStyleHidden(el: Element): boolean {
  const style = getWindow(el) ? getCachedComputedStyle(el) : (el as HTMLElement).style;
  return (
    !!style &&
    (style.display === "none" || style.visibility === "hidden" || isVisuallyHidden(style))
  );
}

function isIconLigature(el: Element, node: Node): boolean {
  if (!getWindow(el) || !/^[a-z0-9_]{3,}$/.test(node.textContent?.trim() ?? "")) return false;
  const style = getCachedComputedStyle(el);
  if (!/^["']?Material (Icons|Symbols)\b/i.test(style.fontFamily)) return false;
  const range = el.ownerDocument.createRange();
  if (!range.getBoundingClientRect) return false;
  range.selectNodeContents(node);
  const width = range.getBoundingClientRect().width;
  return width > 0 && width <= parseFloat(style.fontSize) * 1.1;
}

function collectVisibleText(el: Element): string {
  let text = "";
  for (const node of el.childNodes) {
    if (node.nodeType === 3 /* TEXT_NODE */) {
      if (!isIconLigature(el, node)) text += node.textContent ?? "";
    } else if (node.nodeType === 1 /* ELEMENT_NODE */) {
      const child = node as Element;
      const tag = child.tagName.toLowerCase();
      // Skip non-rendered elements — their content is not visible text
      if (tag === "style" || tag === "script" || tag === "svg" || tag === "noscript") continue;
      // Skip elements removed from the accessibility tree
      if (child.getAttribute("aria-hidden") === "true") continue;
      if (isStyleHidden(child)) continue;
      // Skip role=img and role=presentation (icon wrappers)
      const role = child.getAttribute("role");
      if (role === "img" || role === "presentation" || role === "none") continue;
      // accname step 2I pads each traversed node with a space. Without it,
      // words that render in separate boxes arrive glued: a title followed by
      // a paragraph reads as "ManagerLong", a word no one can search for and
      // one that matches nothing in the accessible name.
      text += ` ${collectVisibleText(child)} `;
    }
  }
  return text;
}

/**
 * Extract truly visible text from an element, excluding:
 * - Non-rendered elements (style, script, SVG)
 * - Elements with role="img" or role="presentation"
 * - aria-hidden subtrees
 * - Elements CSS hides with display:none or visibility:hidden
 *
 * Element boundaries contribute a space and whitespace runs collapse, so the
 * result reads as the page does however the markup is indented.
 */
export function getVisibleText(el: Element): string {
  if (isStyleHidden(el)) return "";
  return collectVisibleText(el).replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Visibility helpers
// ---------------------------------------------------------------------------

/** Check if an element or any ancestor has inline visibility:hidden. */
export function isVisibilityHidden(el: Element): boolean {
  let current: Element | null = el;
  while (current) {
    if (current instanceof HTMLElement && current.style.visibility === "hidden") return true;
    current = current.parentElement;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Explicit accessible name (aria-labelledby > aria-label > title attribute)
// ---------------------------------------------------------------------------

/**
 * Return the explicit accessible name for an element, checking only
 * aria-labelledby, aria-label, and the title attribute. Does NOT fall
 * through to text content, alt, labels, or other naming mechanisms.
 */
export function getExplicitAccessibleName(el: Element): string {
  // aria-labelledby
  const labelledBy = getLabelledByText(el);
  if (labelledBy) return labelledBy;

  // aria-label
  const ariaLabel = el.getAttribute("aria-label")?.trim();
  if (ariaLabel) return ariaLabel;

  // title attribute
  const title = el.getAttribute("title")?.trim();
  if (title) return title;

  return "";
}

// ---------------------------------------------------------------------------
// Shadow DOM
// ---------------------------------------------------------------------------

/** Check whether an element is inside a Shadow DOM tree. */
export function isInShadowDOM(el: Element): boolean {
  return el.getRootNode() instanceof ShadowRoot;
}
