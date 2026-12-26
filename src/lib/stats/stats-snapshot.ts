import type { SportType } from "@/graphql/enums.generated";
import { isKnownSport } from "@/lib/constants";
import { isUserStatsRow } from "@/lib/types/stats/base";
import { type GameStatsSnapshot, SPORT_CATEGORIES } from "./categories";
import type { GameStatsFragment } from "./game-stats.generated";

export function statsSnapshotOf(
  sportType: SportType,
  stats: GameStatsFragment | null,
): GameStatsSnapshot {
  if (!isKnownSport(sportType)) return {};

  return Object.fromEntries(
    SPORT_CATEGORIES[sportType].map((category) => [
      category,
      stats?.[category]?.filter(isUserStatsRow) ?? null,
    ]),
  );
}
