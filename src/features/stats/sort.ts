import type { NumberStatKey, StatsDefinition } from "@/features/stats/definition";

export type SortDirection = "ascending" | "descending";

export interface StatSort<T> {
  key: NumberStatKey<T>;
  direction: SortDirection;
}

export function initialSort<T>({
  defaultSort,
}: Pick<StatsDefinition<T>, "defaultSort">): StatSort<T> | null {
  return defaultSort === null ? null : { key: defaultSort, direction: "descending" };
}

export function toggleSort<T>(
  previous: StatSort<T> | null,
  key: NumberStatKey<T>,
): StatSort<T> {
  const wasAscending = previous?.key === key && previous.direction === "ascending";
  return { key, direction: wasAscending ? "descending" : "ascending" };
}

export function sortByNumber<Row>(
  rows: readonly Row[],
  numberOf: (row: Row) => number | null,
  direction: SortDirection,
): Row[] {
  return rows.toSorted((a, b) => {
    const x = numberOf(a);
    const y = numberOf(b);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return direction === "descending" ? y - x : x - y;
  });
}
