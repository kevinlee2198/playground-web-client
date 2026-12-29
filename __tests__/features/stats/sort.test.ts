import { initialSort, sortByNumber, toggleSort } from "@/features/stats/sort";
import { describe, expect, it } from "vitest";

interface Row {
  points: number | null;
  assists: number | null;
}

describe("sortByNumber", () => {
  const numberOf = ([, value]: [string, number | null]) => value;
  const names = (rows: [string, number | null][]) => rows.map(([name]) => name).join("");

  it("puts rows without a value last in both directions", () => {
    const rows: [string, number | null][] = [["a", 5], ["b", null], ["c", 9], ["d", 0], ["e", null]];

    expect(names(sortByNumber(rows, numberOf, "descending"))).toBe("cadbe");
    expect(names(sortByNumber(rows, numberOf, "ascending"))).toBe("dacbe");
  });

  it("keeps the incoming order of equal values in both directions, and the input itself", () => {
    const rows: [string, number | null][] = [["a", 7], ["b", 3], ["c", 7], ["d", 3]];

    expect(names(sortByNumber(rows, numberOf, "descending"))).toBe("acbd");
    expect(names(sortByNumber(rows, numberOf, "ascending"))).toBe("bdac");
    expect(names(rows)).toBe("abcd");
  });
});

describe("the sort of a grid", () => {
  it("starts with the highest value of the default stat, or in no order", () => {
    expect(initialSort<Row>({ defaultSort: "points" })).toEqual({
      key: "points",
      direction: "descending",
    });
    expect(initialSort<Row>({ defaultSort: null })).toBeNull();
  });

  it("turns around on the same stat and starts ascending on another", () => {
    const ascending = toggleSort<Row>({ key: "points", direction: "descending" }, "points");
    expect(ascending).toEqual({ key: "points", direction: "ascending" });
    expect(toggleSort(ascending, "points")).toEqual({ key: "points", direction: "descending" });
    expect(toggleSort(ascending, "assists")).toEqual({ key: "assists", direction: "ascending" });
    expect(toggleSort<Row>(null, "points")).toEqual({ key: "points", direction: "ascending" });
  });
});
