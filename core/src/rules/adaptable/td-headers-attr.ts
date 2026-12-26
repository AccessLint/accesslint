import { defineElementRule } from "../define-rule";

export const tdHeadersAttr = defineElementRule({
  id: "adaptable/td-headers-attr",
  actRuleIds: ["a25f45"],
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  description: "All cells in a table using headers attribute must reference valid header IDs.",
  guidance:
    "The headers attribute on table cells must reference IDs of header cells (th or td) within the same table. This creates explicit associations for screen readers. Verify all referenced IDs exist and spell them correctly. For simple tables, consider using scope on th elements instead.",
  applicable: (doc) => doc.querySelector("td[headers], th[headers]") !== null,
  selector: "td[headers]",
  check(td) {
    const table = td.closest("table");
    if (!table) return;

    const cellId = td.getAttribute("id");
    const headerIds = td.getAttribute("headers")!.split(/\s+/);
    for (const id of headerIds) {
      // Self-referencing headers are invalid
      if (id === cellId) {
        return {
          impact: "serious",
          message: `Headers attribute references the cell itself ("${id}").`,
        };
      }

      const escapedId = CSS.escape(id);
      if (!table.querySelector(`th#${escapedId}, td#${escapedId}`)) {
        return {
          impact: "serious",
          message: `Headers attribute references non-existent ID "${id}".`,
        };
      }
    }
  },
});
