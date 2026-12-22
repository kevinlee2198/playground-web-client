import type { TypedDocument } from "@/lib/graphql/typed-document";
import type { StatCategoryKey, StatsFragment } from "./categories";
import {
  GameBaseballBattingStatsDocument,
  GameBaseballFieldingStatsDocument,
  GameBaseballPitchingStatsDocument,
  GameBasketballStatsDocument,
  GameFootballDefensiveStatsDocument,
  GameFootballOffensiveStatsDocument,
  GameFootballSpecialTeamsStatsDocument,
  GamePickleballStatsDocument,
  GameTennisStatsDocument,
  GameVolleyballStatsDocument,
} from "./game-stats.generated";

type StatsPageDocument<TRow> = TypedDocument<
  {
    stats: {
      edges: { node: TRow }[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  },
  { gameId: string; first: number; after?: string | null }
>;

export const STATS_QUERIES: {
  readonly [K in StatCategoryKey]: StatsPageDocument<StatsFragment<K>>;
} = {
  BASKETBALL: GameBasketballStatsDocument,
  PICKLEBALL: GamePickleballStatsDocument,
  TENNIS: GameTennisStatsDocument,
  VOLLEYBALL: GameVolleyballStatsDocument,
  BASEBALL_BATTING: GameBaseballBattingStatsDocument,
  BASEBALL_PITCHING: GameBaseballPitchingStatsDocument,
  BASEBALL_FIELDING: GameBaseballFieldingStatsDocument,
  FOOTBALL_OFFENSIVE: GameFootballOffensiveStatsDocument,
  FOOTBALL_DEFENSIVE: GameFootballDefensiveStatsDocument,
  FOOTBALL_SPECIAL_TEAMS: GameFootballSpecialTeamsStatsDocument,
};
