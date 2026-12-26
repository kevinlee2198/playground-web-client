import { isUserStatsRow } from "@/lib/types/stats/base";
import type { GameStatsSnapshot } from "./categories";
import type { GameStatsFragment } from "./game-stats.generated";

export function userStatsOf(stats: GameStatsFragment): GameStatsSnapshot {
  return Object.fromEntries(
    Object.entries(stats).map(([category, rows]) => [
      category,
      rows?.filter((row) => isUserStatsRow(row)) ?? null,
    ]),
  );
}
