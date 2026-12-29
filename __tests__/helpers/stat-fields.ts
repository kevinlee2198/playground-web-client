import { GamePageDocument } from "@/app/[locale]/game/[id]/game-page.generated";
import * as saveStatsDocuments from "@/features/stats/save-stats.generated";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import { STAT_CATEGORIES, type StatCategoryKey } from "@/features/stats/categories";
import type { ComputedColumn } from "@/features/stats/definition";
import { compareSelections } from "./selection-comparison";

export const CATEGORY_KEYS = Object.keys(STAT_CATEGORIES) as StatCategoryKey[];

const SHARED_FIELDS = new Set(["id", "version"]);

export const GAME_PAGE_PATHS = compareSelections(GamePageDocument, GamePageDocument).same;

export function statFieldsOf(category: StatCategoryKey): string[] {
  const ofRow = new RegExp(`/${STAT_CATEGORIES[category].typeName}\\.(\\w+)$`);
  return GAME_PAGE_PATHS.flatMap((path) => ofRow.exec(path)?.[1] ?? []).filter(
    (field) => !SHARED_FIELDS.has(field),
  );
}

export function saveDocumentOf(category: StatCategoryKey): TypedDocument<object, unknown> {
  const documents: Readonly<Record<string, string>> = saveStatsDocuments;
  return documents[`Save${STAT_CATEGORIES[category].typeName}Document`] as TypedDocument<object, unknown>;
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
