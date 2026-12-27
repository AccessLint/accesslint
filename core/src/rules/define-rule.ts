import type { Rule, RuleOptions, Violation } from "./types";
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
  options: RuleOptions | undefined,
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

function* selectInRoot<Selector extends string>(root: Element, selector: Selector) {
  if (root.matches(selector)) yield root as SelectedElement<Selector>;
  yield* root.querySelectorAll<SelectedElement<Selector>>(selector);
}

export function* checkElements<Selector extends string>(
  doc: Document,
  ruleId: string,
  shouldPause: () => boolean,
  options: RuleOptions | undefined,
  { selector, skipAriaHidden = true, check }: ElementCheck<Selector>,
): RuleSteps {
  const violations: Violation[] = [];
  let visited = 0;
  const candidates = options?.root
    ? selectInRoot(options.root, selector)
    : doc.querySelectorAll<SelectedElement<Selector>>(selector);
  for (const element of candidates) {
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
    run: resumable((doc, shouldPause, options) =>
      checkElements(doc, metadata.id, shouldPause, options, { selector, skipAriaHidden, check }),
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
