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

export type RuleSteps = Generator<void, Violation[]>;
type StartRule = (
  doc: Document,
  shouldPause: () => boolean,
  options: Parameters<Rule["run"]>[1],
) => RuleSteps;
export const resumableRules = new WeakMap<Rule["run"], StartRule>();

export function resumable(start: StartRule): Rule["run"] {
  const run: Rule["run"] = (doc, options) => {
    const steps = start(doc, () => false, options);
    let result = steps.next();
    while (!result.done) result = steps.next();
    return result.value;
  };
  resumableRules.set(run, start);
  return run;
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

export function* checkElements<Selector extends string>(
  doc: Document,
  ruleId: string,
  shouldPause: () => boolean,
  { selector, skipAriaHidden = true, check }: ElementCheck<Selector>,
): RuleSteps {
  const violations: Violation[] = [];
  let visited = 0;
  for (const element of doc.querySelectorAll<SelectedElement<Selector>>(selector)) {
    const finding = skipAriaHidden && isAriaHidden(element) ? undefined : check(element, doc);
    if (finding) violations.push(createViolation(ruleId, element, finding));
    if ((finding || ++visited % 16 === 0) && shouldPause()) yield;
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
    run: resumable((doc, shouldPause) =>
      checkElements(doc, metadata.id, shouldPause, { selector, skipAriaHidden, check }),
    ),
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
