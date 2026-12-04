import { describe, expect, it } from "vitest";
import { isNumericColumn, nextSort, sortRows } from "./tableSort";

const rows = [
  ["b", 10],
  ["a10", null],
  ["a2", 2],
];

describe("table sorting", () => {
  it("sorts strings naturally and numbers numerically", () => {
    expect(sortRows(rows, { column: 0, dir: "ascending" }).map((r) => r[0])).toEqual(["a2", "a10", "b"]);
    expect(sortRows(rows, { column: 1, dir: "descending" }).map((r) => r[1])).toEqual([10, 2, null]);
  });

  it("keeps nulls last in both directions", () => {
    expect(sortRows(rows, { column: 1, dir: "ascending" }).map((r) => r[1])).toEqual([2, 10, null]);
  });

  it("cycles ascending -> descending -> off", () => {
    const asc = nextSort(null, 1);
    const desc = nextSort(asc, 1);
    expect([asc, desc, nextSort(desc, 1)]).toEqual([{ column: 1, dir: "ascending" }, { column: 1, dir: "descending" }, null]);
  });

  it("detects numeric columns", () => {
    expect(isNumericColumn(rows, 1)).toBe(true);
    expect(isNumericColumn(rows, 0)).toBe(false);
  });
});
