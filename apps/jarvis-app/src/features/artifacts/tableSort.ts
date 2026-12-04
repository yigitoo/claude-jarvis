import type { TableCell, TableContent } from "../../shared/api/schemas";

export type SortDir = "ascending" | "descending";
export interface SortState {
  column: number;
  dir: SortDir;
}

/** Nulls last; numbers numerically; strings with locale-aware natural order. */
export function compareCells(a: TableCell, b: TableCell): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function sortRows(rows: TableContent["rows"], sort: SortState | null): TableContent["rows"] {
  if (!sort) return rows;
  const sign = sort.dir === "ascending" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i }))
    .sort((x, y) => {
      const c = compareCells(x.row[sort.column] ?? null, y.row[sort.column] ?? null);
      // Keep nulls last in both directions; stable for ties.
      if (x.row[sort.column] === null || y.row[sort.column] === null) return c || x.i - y.i;
      return sign * c || x.i - y.i;
    })
    .map((r) => r.row);
}

/** Click cycles: ascending -> descending -> unsorted. */
export function nextSort(current: SortState | null, column: number): SortState | null {
  if (current?.column !== column) return { column, dir: "ascending" };
  return current.dir === "ascending" ? { column, dir: "descending" } : null;
}

/** A column is numeric when every non-null cell is a number. */
export function isNumericColumn(rows: TableContent["rows"], column: number): boolean {
  let seen = false;
  for (const r of rows) {
    const v = r[column];
    if (v === null || v === undefined) continue;
    if (typeof v !== "number") return false;
    seen = true;
  }
  return seen;
}
