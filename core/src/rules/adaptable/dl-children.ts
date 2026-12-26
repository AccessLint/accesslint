import { defineElementRule } from "../define-rule";

export const dlChildren = defineElementRule({
  id: "adaptable/dl-children",
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  description: "<dt> and <dd> elements must be contained in a <dl>.",
  guidance:
    "Definition terms (<dt>) and definitions (<dd>) only have semantic meaning inside a definition list (<dl>). Outside of <dl>, they're treated as generic text. Wrap related <dt> and <dd> pairs in a <dl> element to convey the term/definition relationship to assistive technologies.",
  selector: "dt, dd",
  skipAriaHidden: false,
  check(el) {
    const parent = el.parentElement;
    const parentTag = parent?.tagName.toLowerCase();
    if (parentTag === "dl") return;
    if (parentTag === "div" && parent?.parentElement?.tagName.toLowerCase() === "dl") return;

    return {
      impact: "serious",
      message: `<${el.tagName.toLowerCase()}> is not contained in a <dl>.`,
    };
  },
});
