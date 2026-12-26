import { defineElementRule } from "../define-rule";
import { getAccessibleName } from "../utils/aria";
import { isPresentationalTable } from "./table-utils";

export const emptyTableHeader = defineElementRule({
  id: "adaptable/empty-table-header",
  wcag: ["1.3.1"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  browserHint:
    "Screenshot the table to see which header cells are visually empty, then add text content or aria-label.",
  description: "Table header cells should have visible text.",
  guidance:
    "Empty table headers provide no information to screen reader users. Either add descriptive text to the header, or if the header is intentionally empty (like a corner cell), consider using a td element instead or adding a visually hidden label.",
  selector: "th",
  check(th) {
    // Skip if table is presentational
    if (isPresentationalTable(th.closest("table"))) return;

    // Check for accessible name
    if (getAccessibleName(th)) return;
    return {
      impact: "minor",
      message: "Table header cell is empty. Add text or use aria-label.",
    };
  },
});
