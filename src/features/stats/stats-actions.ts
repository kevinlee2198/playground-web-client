"use server";

import { change, type Outcome, type Owner } from "@/lib/graphql/change";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import type { StatCategoryKey, StatsFragment } from "@/features/stats/categories";
import {
  SaveBaseballBattingStatsDocument,
  SaveBaseballFieldingStatsDocument,
  SaveBaseballPitchingStatsDocument,
  SaveBasketballStatsDocument,
  SaveFootballDefensiveStatsDocument,
  SaveFootballOffensiveStatsDocument,
  SaveFootballSpecialTeamsStatsDocument,
  SavePickleballStatsDocument,
  SaveSoccerStatsDocument,
  SaveTennisStatsDocument,
  SaveVolleyballStatsDocument,
} from "./save-stats.generated";

interface SaveInput {
  gameId: string;
  requestId: string;
  stats: never;
}

interface Saved<K extends StatCategoryKey> {
  __typename: `${string}Response`;
  stats: readonly StatsFragment<K>[];
}

interface Refused {
  __typename: "RefusedError";
  reference: string;
}

const SAVE_DOCUMENTS: {
  readonly [K in StatCategoryKey]: TypedDocument<
    Record<string, Saved<K> | Refused | null>,
    { input: SaveInput }
  >;
} = {
  BASKETBALL: SaveBasketballStatsDocument,
  PICKLEBALL: SavePickleballStatsDocument,
  TENNIS: SaveTennisStatsDocument,
  VOLLEYBALL: SaveVolleyballStatsDocument,
  SOCCER: SaveSoccerStatsDocument,
  BASEBALL_BATTING: SaveBaseballBattingStatsDocument,
  BASEBALL_PITCHING: SaveBaseballPitchingStatsDocument,
  BASEBALL_FIELDING: SaveBaseballFieldingStatsDocument,
  FOOTBALL_OFFENSIVE: SaveFootballOffensiveStatsDocument,
  FOOTBALL_DEFENSIVE: SaveFootballDefensiveStatsDocument,
  FOOTBALL_SPECIAL_TEAMS: SaveFootballSpecialTeamsStatsDocument,
};

export async function saveCategoryStats<K extends StatCategoryKey>(
  owner: Owner,
  category: K,
  input: SaveInput,
): Promise<Outcome<Saved<K>, Refused>> {
  return change(owner, SAVE_DOCUMENTS[category], { input });
}
