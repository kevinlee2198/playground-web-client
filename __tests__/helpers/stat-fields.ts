import { STAT_CATEGORIES, type StatCategoryKey } from "@/lib/stats/categories";
import type { ComputedColumn } from "@/lib/stats/definition";
import { STATS_QUERIES } from "@/lib/stats/queries";
import { compareSelections } from "./selection-comparison";

export const CATEGORY_KEYS = Object.keys(STAT_CATEGORIES) as StatCategoryKey[];

const SHARED_FIELDS = new Set(["id", "version"]);

export function selectedPaths(category: StatCategoryKey): string[] {
  const query = STATS_QUERIES[category];
  return compareSelections(query, query).same;
}

export function statFieldsOf(category: StatCategoryKey): string[] {
  const ofRow = new RegExp(`\\.node/${STAT_CATEGORIES[category].typeName}\\.(\\w+)$`);
  return selectedPaths(category)
    .flatMap((path) => ofRow.exec(path)?.[1] ?? [])
    .filter((field) => !SHARED_FIELDS.has(field));
}

function fieldsReadBy(value: ComputedColumn<never, string>["value"]): string[] {
  const read = new Set<string>();
  const row = new Proxy({}, {
    get: (_row, field) => {
      read.add(String(field));
      return 1;
    },
  });
  value(row as never);
  return [...read];
}

export function columnFieldsOf(category: StatCategoryKey): string[][] {
  return STAT_CATEGORIES[category].definition.columns.map((column) => {
    switch (column.kind) {
      case "field":
      case "flag":
        return [column.key];
      case "madeAttempted":
        return [column.made, column.attempted];
      case "computed":
        return fieldsReadBy(column.value);
    }
  });
}
