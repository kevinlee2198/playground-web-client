import {
  saveBaseballBattingStats,
  saveBaseballFieldingStats,
  saveBaseballPitchingStats,
  saveBasketballStats,
  saveFootballDefensiveStats,
  saveFootballOffensiveStats,
  saveFootballSpecialTeamsStats,
  savePickleballStats,
  saveTennisStats,
  saveVolleyballStats,
} from "@/app/[locale]/game/stats-actions";
import type { Outcome, Owner } from "@/lib/graphql/change";
import type { StatCategoryKey, StatsFragment } from "@/lib/stats/categories";
import type { CellValue, Entries } from "./entering";

interface StatsChange {
  userId: string;
  set: Record<string, CellValue>;
  increments: { field: string; by: number }[];
}

type SaveOutcome<K extends StatCategoryKey> = Outcome<
  { stats: readonly StatsFragment<K>[] },
  { __typename: "RefusedError"; reference: string }
>;

const SAVE_STATS: {
  readonly [K in StatCategoryKey]: (
    owner: Owner,
    input: { gameId: string; requestId: string; stats: never },
  ) => Promise<SaveOutcome<K>>;
} = {
  BASKETBALL: saveBasketballStats,
  PICKLEBALL: savePickleballStats,
  TENNIS: saveTennisStats,
  VOLLEYBALL: saveVolleyballStats,
  BASEBALL_BATTING: saveBaseballBattingStats,
  BASEBALL_PITCHING: saveBaseballPitchingStats,
  BASEBALL_FIELDING: saveBaseballFieldingStats,
  FOOTBALL_OFFENSIVE: saveFootballOffensiveStats,
  FOOTBALL_DEFENSIVE: saveFootballDefensiveStats,
  FOOTBALL_SPECIAL_TEAMS: saveFootballSpecialTeamsStats,
};

export function changesOf(entries: Entries): StatsChange[] {
  return Object.entries(entries).map(([userId, row]) => {
    const change: StatsChange = { userId, set: {}, increments: [] };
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
): Promise<SaveOutcome<K>> {
  const stats = changesOf(entries) as never;
  return SAVE_STATS[category](owner, { gameId, requestId, stats });
}
