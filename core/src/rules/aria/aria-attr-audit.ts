import { resumable } from "../define-rule";
import type { Violation } from "../types";
import { auditCache, clearAuditCache } from "../utils/audit-cache";
import { getSelector, getHtmlSnippet } from "../utils/selector";
import { isHiddenForAria } from "../utils/aria";

type ValueConstraint =
  | "boolean"
  | "tristate"
  | "integer"
  | "number"
  | "controls"
  | readonly string[]
  | null;

const ATTRIBUTE_CONSTRAINTS: Record<string, ValueConstraint> = {
  "aria-activedescendant": null,
  "aria-atomic": "boolean",
  "aria-autocomplete": ["inline", "list", "both", "none"],
  "aria-braillelabel": null,
  "aria-brailleroledescription": null,
  "aria-busy": "boolean",
  "aria-checked": "tristate",
  "aria-colcount": "integer",
  "aria-colindex": "integer",
  "aria-colindextext": null,
  "aria-colspan": "integer",
  "aria-controls": "controls",
  "aria-current": ["page", "step", "location", "date", "time", "true", "false"],
  "aria-describedby": null,
  "aria-description": null,
  "aria-details": null,
  "aria-disabled": "boolean",
  "aria-dropeffect": ["copy", "execute", "link", "move", "none", "popup"],
  "aria-errormessage": null,
  "aria-expanded": ["true", "false", "undefined"],
  "aria-flowto": null,
  "aria-grabbed": "boolean",
  "aria-haspopup": ["true", "false", "menu", "listbox", "tree", "grid", "dialog"],
  "aria-hidden": "boolean",
  "aria-invalid": ["grammar", "false", "spelling", "true"],
  "aria-keyshortcuts": null,
  "aria-label": null,
  "aria-labelledby": null,
  "aria-level": "integer",
  "aria-live": ["assertive", "off", "polite"],
  "aria-modal": "boolean",
  "aria-multiline": "boolean",
  "aria-multiselectable": "boolean",
  "aria-orientation": ["horizontal", "vertical", "undefined"],
  "aria-owns": null,
  "aria-placeholder": null,
  "aria-posinset": "integer",
  "aria-pressed": "tristate",
  "aria-readonly": "boolean",
  "aria-relevant": ["additions", "all", "removals", "text"],
  "aria-required": "boolean",
  "aria-roledescription": null,
  "aria-rowcount": "integer",
  "aria-rowindex": "integer",
  "aria-rowindextext": null,
  "aria-rowspan": "integer",
  "aria-selected": null,
  "aria-setsize": "integer",
  "aria-sort": ["ascending", "descending", "none", "other"],
  "aria-valuemax": "number",
  "aria-valuemin": "number",
  "aria-valuenow": "number",
  "aria-valuetext": null,
};

export const VALID_ARIA_ATTRS = new Set(Object.keys(ATTRIBUTE_CONSTRAINTS));

const NO_NAME_ROLES = new Set([
  "caption",
  "code",
  "deletion",
  "emphasis",
  "generic",
  "insertion",
  "mark",
  "none",
  "paragraph",
  "presentation",
  "strong",
  "subscript",
  "superscript",
  "suggestion",
  "term",
  "time",
]);

// Elements where aria-label/aria-labelledby is prohibited because their
// implicit role is "generic" and naming isn't supported.
// NOTE: We intentionally EXCLUDE <span> and <i> — while the ARIA spec
// technically prohibits naming on generic roles, axe-core and real-world
// usage treat aria-label on <span>/<i> as valid (commonly used for icon
// labels).  Flagging them produces many false positives.
const NO_NAME_ELEMENTS = new Set([
  "abbr",
  "bdi",
  "bdo",
  "br",
  "cite",
  "code",
  "data",
  "del",
  "dfn",
  "div",
  "em",
  "ins",
  "kbd",
  "mark",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "small",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
  "wbr",
]);

const WIDGET_ATTRIBUTES = new Set([
  "aria-disabled",
  "aria-errormessage",
  "aria-haspopup",
  "aria-invalid",
]);

const ROLES_PROHIBITING_WIDGET_ATTRIBUTES = new Set([
  "alert",
  "article",
  "banner",
  "blockquote",
  "caption",
  "code",
  "complementary",
  "contentinfo",
  "definition",
  "deletion",
  "emphasis",
  "generic",
  "img",
  "insertion",
  "main",
  "mark",
  "math",
  "navigation",
  "note",
  "paragraph",
  "region",
  "search",
  "status",
  "strong",
  "subscript",
  "superscript",
  "term",
  "time",
  "tooltip",
]);

export interface AriaAttrAuditResult {
  validAttr: Violation[];
  validAttrValue: Violation[];
  prohibitedAttr: Violation[];
}

const ariaAttrCache = auditCache<Document, AriaAttrAuditResult>({ standalone: true });

export function clearAriaAttrAuditCache(): void {
  clearAuditCache(ariaAttrCache);
}

export function* elementsWithAriaAttributes(root: Element): Generator<Element> {
  const walker = root.ownerDocument.createTreeWalker(root, 1 /* NodeFilter.SHOW_ELEMENT */);
  for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
    if (!(node instanceof Element)) continue;
    for (const attr of node.attributes) {
      if (attr.name.startsWith("aria-")) {
        yield node;
        break;
      }
    }
  }
}

export function hasAriaAttributes(doc: Document): boolean {
  return !elementsWithAriaAttributes(doc.documentElement).next().done;
}

type AttributeIssue = Pick<Violation, "message" | "fix">;

function checkControls(el: Element, value: string): AttributeIssue | undefined {
  if (!el.matches('[aria-expanded="true" i], [role="tab" i][aria-selected="true" i]')) return;
  if (isHiddenForAria(el)) return;

  const missing = value.split(/\s+/).filter((id) => !el.ownerDocument.getElementById(id));
  if (!missing.length) return;

  return {
    message: `aria-controls has unresolved ID references (${missing.join(", ")}).`,
    fix: {
      type: "suggest",
      suggestion: "Reference the IDs of the elements controlled by this widget.",
    },
  };
}

function checkState(
  name: string,
  value: string,
  constraint: "boolean" | "tristate",
): AttributeIssue | undefined {
  if (value === "true" || value === "false") return;
  if (constraint === "tristate" && value === "mixed") return;

  const expected = constraint === "tristate" ? '"true", "false", or "mixed"' : '"true" or "false"';
  return {
    message: `${name} must be ${expected}, got "${value}".`,
    fix: { type: "set-attribute", attribute: name, value: "false" },
  };
}

function checkAttributeValue(el: Element, attr: Attr): AttributeIssue | undefined {
  const name = attr.name;
  const constraint = ATTRIBUTE_CONSTRAINTS[name];
  if (!constraint) return;

  const value = attr.value.trim();
  if (constraint === "boolean" || constraint === "tristate")
    return checkState(name, value, constraint);

  // Skip empty values — there's no value to validate (inapplicable)
  if (!value) return;

  switch (constraint) {
    case "controls":
      return checkControls(el, value);
    case "integer":
      if (/^-?\d+$/.test(value)) return;
      return {
        message: `${name} must be an integer, got "${value}".`,
        fix: { type: "suggest", suggestion: `Set ${name} to a valid integer value` },
      };
    case "number":
      if (!Number.isNaN(Number(value))) return;
      return {
        message: `${name} must be a number, got "${value}".`,
        fix: { type: "suggest", suggestion: `Set ${name} to a valid number value` },
      };
    default:
      if (value.split(/\s+/).every((token) => constraint.includes(token))) return;
      return {
        message: `Invalid value "${value}" for ${name}.`,
        fix: { type: "suggest", suggestion: `Set ${name} to one of: ${constraint.join(", ")}` },
      };
  }
}

function prohibitedName(el: Element, role: string): AttributeIssue | undefined {
  const attribute = ["aria-label", "aria-labelledby"].find((name) => el.hasAttribute(name));
  if (!attribute) return;

  const target = role ? `role "${role}"` : `<${el.tagName.toLowerCase()}> elements`;
  return {
    message: `aria-label and aria-labelledby are prohibited on ${target}.`,
    fix: { type: "remove-attribute", attribute },
  };
}

function* prohibitedAttributes(el: Element, attributes: Attr[]): Generator<AttributeIssue> {
  const role = el.getAttribute("role")?.trim().toLowerCase() ?? "";
  const tag = el.tagName.toLowerCase();
  const prohibitsNaming = role ? NO_NAME_ROLES.has(role) : NO_NAME_ELEMENTS.has(tag);
  const checkWidgetAttributes = ROLES_PROHIBITING_WIDGET_ATTRIBUTES.has(role);
  if (!prohibitsNaming && !checkWidgetAttributes) return;
  if (isHiddenForAria(el)) return;

  if (prohibitsNaming) {
    const issue = prohibitedName(el, role);
    if (issue) yield issue;
  }

  if (!checkWidgetAttributes) return;
  for (const { name } of attributes) {
    const genericDescription = role === "generic" && name === "aria-roledescription";
    if (!genericDescription && !WIDGET_ATTRIBUTES.has(name)) continue;
    yield {
      message: `Attribute "${name}" is prohibited on role "${role}".`,
      fix: { type: "remove-attribute", attribute: name },
    };
  }
}

export function ariaAttrCheck(group: keyof AriaAttrAuditResult) {
  return resumable(function* (doc, shouldPause) {
    const result = yield* runAriaAttrAudit(doc, shouldPause);
    return result[group];
  });
}

function* runAriaAttrAudit(
  doc: Document,
  shouldPause: () => boolean,
): Generator<void, AriaAttrAuditResult> {
  const cache = ariaAttrCache();
  const cached = cache.get(doc);
  if (cached) return cached;

  const validAttr: Violation[] = [];
  const validAttrValue: Violation[] = [];
  const prohibitedAttr: Violation[] = [];
  let visited = 0;

  for (const el of doc.querySelectorAll("*")) {
    if (++visited % 16 === 0 && shouldPause()) yield;
    const attributes: Attr[] = [];
    for (const attr of el.attributes) {
      if (attr.name.startsWith("aria-")) attributes.push(attr);
    }
    if (!attributes.length) continue;

    // Lazily compute selector/html only when a violation is found
    let target: Pick<Violation, "selector" | "html" | "element"> | undefined;
    function getTarget() {
      target ??= { selector: getSelector(el), html: getHtmlSnippet(el), element: el };
      return target;
    }

    // --- aria-valid-attr ---
    const invalid = attributes.find((attr) => !VALID_ARIA_ATTRS.has(attr.name));
    if (invalid) {
      validAttr.push({
        ruleId: "aria/aria-valid-attr",
        ...getTarget(),
        impact: "critical",
        message: `Invalid ARIA attribute "${invalid.name}".`,
        fix: { type: "remove-attribute", attribute: invalid.name },
      });
    }

    // --- aria-valid-attr-value ---
    for (const attr of attributes) {
      const issue = checkAttributeValue(el, attr);
      if (!issue) continue;
      validAttrValue.push({
        ruleId: "aria/aria-valid-attr-value",
        ...getTarget(),
        impact: "critical",
        ...issue,
      });
    }

    // --- aria-prohibited-attr (only for non-hidden elements) ---
    for (const issue of prohibitedAttributes(el, attributes)) {
      prohibitedAttr.push({
        ruleId: "aria/aria-prohibited-attr",
        ...getTarget(),
        impact: "serious",
        ...issue,
      });
    }
    if (target && shouldPause()) yield;
  }

  const result = { validAttr, validAttrValue, prohibitedAttr };
  cache.set(doc, result);
  return result;
}
