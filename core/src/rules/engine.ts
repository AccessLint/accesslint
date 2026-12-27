import type {
  Rule,
  DeclarativeRule,
  CheckType,
  ChildInvalidCheck,
  AttributeValueCheck,
} from "./types";
import { checkElements, resumable } from "./define-rule";

const CHECK_TYPES = new Set<string>([
  "selector-exists",
  "attribute-value",
  "attribute-missing",
  "attribute-regex",
  "child-required",
  "child-invalid",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/**
 * Validate a declarative rule spec. Returns an error message string if
 * invalid, or null if valid.
 */
export function validateDeclarativeRule(spec: unknown): string | null {
  if (!isRecord(spec)) return "Rule spec must be an object";
  if (!isNonEmptyString(spec.id)) return "Rule must have a non-empty string id";
  if (!isNonEmptyString(spec.selector)) return "Rule must have a non-empty string selector";
  if (!isRecord(spec.check)) return "Rule must have a check object";

  const check = spec.check;
  if (typeof check.type !== "string" || !CHECK_TYPES.has(check.type)) {
    return `Invalid check type: ${String(check.type)}`;
  }
  if (
    typeof spec.impact !== "string" ||
    !["critical", "serious", "moderate", "minor"].includes(spec.impact)
  ) {
    return "Rule must have a valid impact (critical|serious|moderate|minor)";
  }
  if (!isNonEmptyString(spec.message)) return "Rule must have a non-empty message";
  if (typeof spec.description !== "string") return "Rule must have a description string";
  if (!Array.isArray(spec.wcag)) return "Rule must have a wcag array";
  if (spec.level !== "A" && spec.level !== "AA") return "Rule must have level A or AA";

  // Validate check-specific fields
  return validateCheckFields(check);
}

function validateCheckFields(check: Record<string, unknown>): string | null {
  const type = check.type;
  if (
    typeof type === "string" &&
    type.startsWith("attribute-") &&
    typeof check.attribute !== "string"
  ) {
    return `${type} check requires attribute string`;
  }

  switch (type) {
    case "selector-exists":
    case "attribute-missing":
      return null;
    case "attribute-value":
      if (![">", "<", "=", "!=", "in", "not-in"].includes(check.operator as string)) {
        return "attribute-value check requires valid operator";
      }
      if (check.value === undefined) return "attribute-value check requires value";
      return null;
    case "attribute-regex":
      return validatePattern(check);
    case "child-required":
      if (typeof check.childSelector !== "string")
        return "child-required check requires childSelector string";
      return null;
    case "child-invalid":
      if (!Array.isArray(check.allowedChildren))
        return "child-invalid check requires allowedChildren array";
      return null;
    default:
      return `Unknown check type: ${String(type)}`;
  }
}

function validatePattern(check: Record<string, unknown>): string | null {
  if (typeof check.pattern !== "string") return "attribute-regex check requires pattern string";
  if (typeof check.shouldMatch !== "boolean")
    return "attribute-regex check requires shouldMatch boolean";
  return null;
}

/** Apply {{value}} and {{tag}} template substitutions to a message string. */
function applyTemplate(template: string, el: Element, check: CheckType): string {
  let result = template;
  if (result.includes("{{tag}}")) {
    result = result.replace(/\{\{tag\}\}/g, el.tagName.toLowerCase());
  }
  if (result.includes("{{value}}")) {
    let value = "";
    if ("attribute" in check && check.attribute) {
      value = el.getAttribute(check.attribute) ?? "";
    }
    result = result.replace(/\{\{value\}\}/g, value);
  }
  return result;
}

/**
 * Compile a declarative rule JSON spec into a Rule object with a
 * generated run() method.
 */
export function compileDeclarativeRule(spec: DeclarativeRule): Rule {
  const skipAriaHidden = spec.skipAriaHidden !== false; // default true

  return {
    id: spec.id,
    category: spec.id.split("/")[0],
    actRuleIds: spec.actRuleIds,
    wcag: spec.wcag,
    level: spec.level,
    tags: spec.tags,
    fixability: spec.fixability,
    browserHint: spec.browserHint,
    description: spec.description,
    guidance: spec.guidance,
    run: resumable(function* (doc, shouldPause, options) {
      const messageFor = createMessageCheck(spec.check, spec.message);
      if (!messageFor) return [];
      return yield* checkElements(doc, spec.id, shouldPause, options, {
        selector: spec.selector,
        skipAriaHidden,
        check(element) {
          const message = messageFor(element);
          if (message === undefined) return;
          return { impact: spec.impact, message, fix: spec.fix, element };
        },
      });
    }),
  };
}

type MessageCheck = (element: Element) => string | undefined;

function createMessageCheck(check: CheckType, template: string): MessageCheck | undefined {
  const message = (element: Element) => applyTemplate(template, element, check);

  switch (check.type) {
    case "selector-exists":
      return message;
    case "attribute-missing":
      return (element) => {
        if (!element.hasAttribute(check.attribute)) return message(element);
      };
    case "attribute-value":
      return (element) => {
        const value = element.getAttribute(check.attribute);
        if (value !== null && isAttributeViolation(value, check)) return message(element);
      };
    case "attribute-regex": {
      let pattern: RegExp;
      try {
        pattern = new RegExp(check.pattern, check.flags);
      } catch {
        return; // invalid regex — skip rule silently
      }
      return (element) => {
        const value = element.getAttribute(check.attribute);
        if (value === null) return;
        pattern.lastIndex = 0;
        if (pattern.test(value) !== check.shouldMatch) return message(element);
      };
    }
    case "child-required":
      return (element) => {
        if (!element.querySelector(check.childSelector)) return message(element);
      };
    case "child-invalid":
      return createChildCheck(check, message);
  }
}

function createChildCheck(check: ChildInvalidCheck, message: MessageCheck): MessageCheck {
  const allowedTags = new Set(check.allowedChildren.map((tag) => tag.toLowerCase()));
  const allowedRoles = new Set(check.allowedChildRoles?.map((role) => role.toLowerCase()));
  const wrappers = check.allowedChildren
    .filter((tag) => tag !== "script" && tag !== "template")
    .map((tag) => `<${tag}>`)
    .join(" or ");

  return (parent) => {
    // Skip elements with role="presentation" or role="none" —
    // presentational containers have no semantics to enforce
    const parentRole = parent.getAttribute("role")?.trim().toLowerCase();
    if (parentRole === "presentation" || parentRole === "none") return;

    // Check for bare text nodes (non-whitespace) — invalid direct children
    for (const node of parent.childNodes) {
      if (node.nodeType === 3 && node.textContent?.trim()) {
        return `<${parent.tagName.toLowerCase()}> contains direct text content. Wrap in ${wrappers}.`;
      }
    }

    for (const child of parent.children) {
      if (allowedTags.has(child.tagName.toLowerCase())) continue;
      // Check child's role attribute
      const role = child.getAttribute("role")?.trim().toLowerCase();
      if (role && allowedRoles.has(role)) continue;
      // Allow role="presentation" / role="none" children (pass-through containers)
      if (role === "presentation" || role === "none") continue;
      // Anchor to the container — it owns the semantics being violated.
      // The message names the offending child via {{tag}}.
      return message(child); // one violation per parent
    }
  };
}

function isAttributeViolation(attrVal: string, { operator, value }: AttributeValueCheck): boolean {
  switch (operator) {
    case ">":
      return parseFloat(attrVal) > (value as number);
    case "<":
      return parseFloat(attrVal) < (value as number);
    case "=":
      return attrVal === String(value);
    case "!=":
      return attrVal !== String(value);
    case "in":
      return Array.isArray(value) && value.includes(attrVal);
    case "not-in":
      return Array.isArray(value) && !value.includes(attrVal);
    default:
      return false;
  }
}
