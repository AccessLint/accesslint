import type { Rule } from "../types";
import { createViolation } from "../define-rule";
import { isAriaHidden } from "../utils/aria";
import { isDataTable, getColIndex, getColumnSpan } from "./table-utils";

// Count rows and columns
function isSmallTable(table: Element): boolean {
  const rows = table.querySelectorAll("tr");
  if (rows.length > 3) return false;

  let maxColumns = 0;
  for (const row of rows) {
    let columns = 0;
    for (const cell of row.querySelectorAll("td, th")) {
      columns += getColumnSpan(cell);
    }
    maxColumns = Math.max(maxColumns, columns);
  }
  return maxColumns <= 3;
}

function headerColumns(table: Element) {
  // Look for th in thead or first row at the same column position
  const headerRow =
    table.querySelector("thead")?.querySelector("tr") ?? table.querySelector("tbody > tr, tr");
  if (!headerRow) return [];

  return Array.from(headerRow.querySelectorAll("th"), (header) => {
    const start = getColIndex(header);
    return { start, end: start + getColumnSpan(header) };
  });
}

function firstCellWithoutHeader(table: Element): Element | undefined {
  if (isAriaHidden(table) || !isDataTable(table)) return;

  // Skip small tables (3x3 or smaller)
  if (isSmallTable(table)) return;
  // If cell has headers attribute, it's associated
  if (table.querySelector("th[scope], td[headers]")) return;

  const columns = headerColumns(table);
  // Check each data cell
  for (const td of table.querySelectorAll("td")) {
    if (isAriaHidden(td)) continue;

    // Skip empty cells — no content to associate
    if (!td.textContent?.trim() && !td.querySelector("img, svg, input, select, textarea")) continue;

    // Skip cells with their own accessible name
    if (td.hasAttribute("aria-label") || td.hasAttribute("aria-labelledby")) continue;

    // Check if there's a th in same row or column
    const row = td.closest("tr");
    if (!row) continue;

    // Check for row header in same row
    if (row.querySelector("th")) continue;

    // Check for column header (colspan-aware)
    const index = getColIndex(td);
    if (!columns.some(({ start, end }) => start <= index && index < end)) return td;
  }
}

export const tdHasHeader: Rule = {
  id: "adaptable/td-has-header",
  category: "adaptable",
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the table to understand its visual layout, then add scope or headers attributes to associate data cells with headers.",
  description: "Data cells in tables larger than 3x3 should have associated headers.",
  guidance:
    "In complex tables, screen reader users need header associations to understand data cells. Use th elements with scope attribute, or the headers attribute on td elements. For simple tables (≤3x3), this is less critical as context is usually clear.",
  run(doc) {
    const violations = [];
    for (const table of doc.querySelectorAll("table")) {
      // Only report first cell per table to avoid noise
      const cell = firstCellWithoutHeader(table);
      if (!cell) continue;

      violations.push(
        createViolation(tdHasHeader.id, cell, {
          impact: "serious",
          message:
            "Data cell has no associated header. Add th elements with scope, or headers attribute.",
        }),
      );
    }
    return violations;
  },
};
