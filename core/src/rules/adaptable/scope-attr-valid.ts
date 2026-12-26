import { defineElementRule } from "../define-rule";

const VALID_SCOPES = new Set(["row", "col", "rowgroup", "colgroup"]);

export const scopeAttrValid = defineElementRule({
  id: "adaptable/scope-attr-valid",
  wcag: ["1.3.1"],
  level: "A",
  fixability: "mechanical",
  description: "The scope attribute on table headers must have a valid value.",
  guidance:
    "The scope attribute tells screen readers which cells a header applies to. Valid values are: row, col, rowgroup, colgroup. Using invalid values breaks the association between headers and cells.",
  selector: "th[scope]",
  check(th) {
    const scope = th.getAttribute("scope")?.toLowerCase();
    if (!scope || VALID_SCOPES.has(scope)) return;

    return {
      impact: "moderate",
      message: `Invalid scope value "${scope}". Use row, col, rowgroup, or colgroup.`,
    };
  },
});
