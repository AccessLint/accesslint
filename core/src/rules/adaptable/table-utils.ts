export function isPresentationalTable(table: Element | null): boolean {
  const role = table?.getAttribute("role");
  return role === "presentation" || role === "none";
}

/**
 * Determine whether a <table> is a data table (as opposed to a layout table).
 * Layout tables should not be checked for header associations.
 */
export function isDataTable(table: Element): boolean {
  if (isPresentationalTable(table)) return false;
  const role = table.getAttribute("role");
  if (role === "table" || role === "grid" || role === "treegrid") return true;

  // Strong data-table signals
  if (table.getAttribute("summary")) return true;
  if (table.querySelector("caption, thead, tfoot, colgroup, th[scope], td[headers]")) return true;

  // Has th elements with meaningful text content
  for (const th of table.querySelectorAll("th")) {
    if (th.textContent?.trim()) return true;
  }
  return false;
}

export function getColumnSpan(cell: Element): number {
  return parseInt(cell.getAttribute("colspan") || "1", 10);
}

/**
 * Compute the column index of a cell accounting for preceding colspan values.
 */
export function getColIndex(cell: Element): number {
  let index = 0;
  for (let prev = cell.previousElementSibling; prev; prev = prev.previousElementSibling) {
    index += getColumnSpan(prev);
  }
  return index;
}
