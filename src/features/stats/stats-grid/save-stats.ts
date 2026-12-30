import { saveCategoryStats } from "@/features/stats/stats-actions";
import type { Owner } from "@/lib/graphql/change";
import type { StatCategoryKey } from "@/features/stats/categories";
import type { CellValue, Entries } from "./entering";

interface StatsChange {
  athleteId: string;
  set: Record<string, CellValue>;
  increments: { field: string; by: number }[];
}

export function changesOf(entries: Entries): StatsChange[] {
  return Object.entries(entries).map(([athleteId, row]) => {
    const change: StatsChange = { athleteId, set: {}, increments: [] };
    for (const [key, { send }] of Object.entries(row)) {
      if ("set" in send) {
        change.set[key] = send.set;
      } else {
        const field = key.replace(/[A-Z]/g, "_$&").toUpperCase();
        change.increments.push({ field, by: send.add });
      }
    }
    return change;
  });
}

export function saveStats<K extends StatCategoryKey>(
  category: K,
  owner: Owner,
  gameId: string,
  requestId: string,
  entries: Entries,
) {
  const stats = changesOf(entries) as never;
  return saveCategoryStats(owner, category, { gameId, requestId, stats });
}
