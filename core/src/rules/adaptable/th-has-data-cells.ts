import { defineElementRule } from "../define-rule";
import { isPresentationalTable } from "./table-utils";

export const thHasDataCells = defineElementRule({
  id: "adaptable/th-has-data-cells",
  actRuleIds: ["d0f69e"],
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  description: "Table headers should be associated with data cells.",
  guidance:
    "Screen readers use <th> elements to announce column or row headers when navigating table cells — for example, reading 'Name: John' when moving to a cell. A table with <th> but no <td> elements means headers describe nothing, and screen readers cannot associate data with headers. Either add <td> data cells, or if this is not tabular data, use non-table markup instead.",
  selector: "table",
  check(table) {
    // Skip tables marked as presentational
    if (isPresentationalTable(table)) return;
    if (!table.querySelector("th") || table.querySelector("td")) return;

    return {
      impact: "serious",
      message: "Table has header cells but no data cells.",
    };
  },
});
