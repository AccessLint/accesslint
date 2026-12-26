import type { Rule, Violation } from "./types";
import { isAriaHidden } from "./utils/aria";
import { getHtmlSnippet, getSelector } from "./utils/selector";

type RuleMetadata = Omit<Rule, "category" | "run">;
type Finding = Omit<Violation, "ruleId" | "selector" | "html">;
type DocumentFinding = Finding & { selector?: string; html?: string };
type SelectedElement<Selector extends string> = Selector extends keyof HTMLElementTagNameMap
  ? HTMLElementTagNameMap[Selector]
  : Element;

interface ElementCheck<Selector extends string> {
  selector: Selector;
  skipAriaHidden?: boolean;
  check(element: SelectedElement<Selector>, doc: Document): Finding | undefined;
}

export function createViolation(ruleId: string, element: Element, finding: Finding): Violation {
  return {
    ruleId,
    selector: getSelector(element),
    html: getHtmlSnippet(element),
    element,
    ...finding,
  };
}

export function checkElements<Selector extends string>(
  doc: Document,
  ruleId: string,
  { selector, skipAriaHidden = true, check }: ElementCheck<Selector>,
): Violation[] {
  const violations: Violation[] = [];
  for (const element of doc.querySelectorAll<SelectedElement<Selector>>(selector)) {
    if (skipAriaHidden && isAriaHidden(element)) continue;
    const finding = check(element, doc);
    if (finding) violations.push(createViolation(ruleId, element, finding));
  }
  return violations;
}

export function defineElementRule<Selector extends string>({
  selector,
  skipAriaHidden,
  check,
  ...metadata
}: RuleMetadata & ElementCheck<Selector>): Rule {
  return {
    ...metadata,
    category: metadata.id.split("/")[0],
    run(doc) {
      return checkElements(doc, metadata.id, { selector, skipAriaHidden, check });
    },
  };
}

export function defineDocumentRule({
  check,
  ...metadata
}: RuleMetadata & {
  check(doc: Document): DocumentFinding | undefined;
}): Rule {
  return {
    ...metadata,
    category: metadata.id.split("/")[0],
    run(doc) {
      const finding = check(doc);
      if (!finding) return [];
      return [{ ruleId: metadata.id, selector: "html", html: "<html>", ...finding }];
    },
  };
}
