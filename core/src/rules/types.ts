/**
 * How easily an agent can fix violations of this rule:
 * - `mechanical`: Deterministic fix, no judgment needed (e.g., remove tabindex > 0)
 * - `contextual`: Needs surrounding context but an LLM can reason about it (e.g., suggest alt text)
 * - `visual`: Requires seeing the rendered output or design intent (e.g., color contrast). Violation context may include computed values like colors and ratios that partially bridge the gap.
 */
export type Fixability = "mechanical" | "contextual" | "visual";

/** Deprecation metadata for a rule that is being phased out. */
export interface DeprecatedInfo {
  /** Why the rule is deprecated or how to migrate away from it. */
  message?: string;
  /** Version that deprecated the rule (no leading "v"), e.g. "0.15.0". */
  deprecatedSince?: string;
  /** Version the rule is expected to be removed in, or null to keep it indefinitely. */
  availableUntil?: string | null;
  /** IDs of replacement rules, e.g. ["labels-and-names/form-label"]. */
  replacedBy?: string[];
}

export interface RuleOptions {
  includeShadowDom?: boolean;
  root?: Element;
}

export interface Rule {
  id: string;
  category: string;
  actRuleIds?: string[];
  wcag: string[];
  level: "A" | "AA" | "AAA";
  tags?: string[];
  /** How easily an agent can fix violations of this rule */
  fixability?: Fixability;
  /** Hint describing what an agent with browser access (screenshots, DevTools) can do to improve fixing or verifying this rule */
  browserHint?: string;
  description: string;
  /** Generic remediation guidance for the AI to contextualize */
  guidance?: string;
  /** Present when the rule is deprecated; consumers should surface it and prefer replacements. */
  deprecated?: DeprecatedInfo;
  /**
   * Optional applicability guard for ACT conformance testing.
   * Return false when the document has no test targets for this rule —
   * the ACT runner will emit `earl:inapplicable` instead of `earl:passed`.
   * Never called during regular audits; only invoked by `runRuleByActId`.
   */
  applicable?: (doc: Document) => boolean;
  run(doc: Document, options?: RuleOptions): Violation[];
}

/** Structured fix suggestion for agents and automated tooling */
export type FixSuggestion =
  | { type: "add-attribute"; attribute: string; value: string }
  | { type: "set-attribute"; attribute: string; value: string }
  | { type: "remove-attribute"; attribute: string }
  | {
      type: "add-element";
      tag: string;
      parent: string;
      attributes?: Record<string, string>;
      textContent?: string;
    }
  | { type: "remove-element" }
  | { type: "add-text-content"; text?: string }
  | { type: "suggest"; suggestion: string };

export interface Violation {
  ruleId: string;
  selector: string;
  html: string;
  impact: "critical" | "serious" | "moderate" | "minor";
  message: string;
  /** Surrounding context for understanding the violation (shown in reports and used by AI) */
  context?: string;
  /** Structured fix suggestion for agents and automated tooling */
  fix?: FixSuggestion;
  element?: Element;
  /**
   * Candidate source locations for the violating element, ordered highest-confidence first.
   * Populated by an opt-in post-processor (e.g. attachReactFiberSource); absent on static audits.
   */
  source?: SourceLocation[];
}

/** A candidate source-code location for a violating DOM element. */
export interface SourceLocation {
  /** Source file path or URL — always opened-able; chunk URLs are resolved via sourcemap before reaching this field. */
  file: string;
  /** 1-based line number. */
  line: number;
  /** 1-based column, when known. */
  column?: number;
  /** Component or function name, when known (e.g. "ProductCard"). */
  symbol?: string;
  /** 0 = JSX literal that produced the element; 1+ = enclosing component(s). */
  ownerDepth: number;
}

export interface TestEngine {
  name: "accesslint";
  version: string;
}

export interface TestEnvironment {
  userAgent: string;
  windowWidth: number;
  windowHeight: number;
  orientationAngle: number;
  orientationType: string;
}

export interface AuditResult {
  url: string;
  timestamp: number;
  testEngine: TestEngine;
  testEnvironment: TestEnvironment;
  violations: Violation[];
  ruleCount: number;
  skippedRules: { ruleId: string; error: string }[];
}

export interface DiffResult {
  /** Violations present in `after` but not in `before` */
  added: Violation[];
  /** Violations present in `before` but not in `after` */
  fixed: Violation[];
  /** Violations present in both */
  unchanged: Violation[];
}

// --- Declarative rule engine types ---

export interface SelectorExistsCheck {
  type: "selector-exists";
}

export interface AttributeValueCheck {
  type: "attribute-value";
  attribute: string;
  operator: ">" | "<" | "=" | "!=" | "in" | "not-in";
  value: number | string | string[];
}

export interface AttributeMissingCheck {
  type: "attribute-missing";
  attribute: string;
}

export interface AttributeRegexCheck {
  type: "attribute-regex";
  attribute: string;
  pattern: string;
  flags?: string;
  shouldMatch: boolean;
}

export interface ChildRequiredCheck {
  type: "child-required";
  childSelector: string;
}

export interface ChildInvalidCheck {
  type: "child-invalid";
  allowedChildren: string[];
  /** Also accept children with these role attribute values */
  allowedChildRoles?: string[];
}

export type CheckType =
  | SelectorExistsCheck
  | AttributeValueCheck
  | AttributeMissingCheck
  | AttributeRegexCheck
  | ChildRequiredCheck
  | ChildInvalidCheck;

export interface DeclarativeRule {
  id: string;
  actRuleIds?: string[];
  selector: string;
  check: CheckType;
  impact: "critical" | "serious" | "moderate" | "minor";
  message: string;
  description: string;
  wcag: string[];
  level: "A" | "AA" | "AAA";
  tags?: string[];
  fixability?: Fixability;
  browserHint?: string;
  guidance?: string;
  fix?: FixSuggestion;
  skipAriaHidden?: boolean;
  documentOnly?: boolean;
}
