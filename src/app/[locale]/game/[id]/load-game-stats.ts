import type { GameStatsRows, StatsRows } from "@/components/game/game-stats";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import { authRequest } from "@/lib/graphql/request";
import type { TypedDocument } from "@/lib/graphql/typed-document";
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

async function loadRows<TField extends string, TRow>(
  document: TypedDocument<
    Record<TField, { edges: { node: TRow }[] }>,
    { gameId: string }
  >,
  field: TField,
  gameId: string,
): Promise<StatsRows<TRow>> {
  try {
    const { data } = await authRequest(document, { gameId });
    return data?.[field]?.edges ?? null;
  } catch (error) {
    console.error(`Failed to load ${field}:`, error);
    return null;
  }
}

export async function loadGameStats({
  id,
  sportType,
  gameStatus,
}: Pick<GameDetailFragment, "id" | "sportType" | "gameStatus">): Promise<GameStatsRows> {
  if (gameStatus === GameStatus.SCHEDULED) return {};

  switch (sportType) {
    case SportType.BASKETBALL:
      return {
        basketballStats: await loadRows(GameBasketballStatsDocument, "basketballStats", id),
      };
    case SportType.PICKLEBALL:
      return {
        pickleballStats: await loadRows(GamePickleballStatsDocument, "pickleballStats", id),
      };
    case SportType.TENNIS:
      return { tennisStats: await loadRows(GameTennisStatsDocument, "tennisStats", id) };
    case SportType.VOLLEYBALL:
      return {
        volleyballStats: await loadRows(GameVolleyballStatsDocument, "volleyballStats", id),
      };
    case SportType.BASEBALL: {
      const [baseballBattingStats, baseballPitchingStats, baseballFieldingStats] =
        await Promise.all([
          loadRows(GameBaseballBattingStatsDocument, "baseballBattingStats", id),
          loadRows(GameBaseballPitchingStatsDocument, "baseballPitchingStats", id),
          loadRows(GameBaseballFieldingStatsDocument, "baseballFieldingStats", id),
        ]);
      return { baseballBattingStats, baseballPitchingStats, baseballFieldingStats };
    }
    case SportType.FOOTBALL: {
      const [
        footballOffensiveStats,
        footballDefensiveStats,
        footballSpecialTeamsStats,
      ] = await Promise.all([
        loadRows(GameFootballOffensiveStatsDocument, "footballOffensiveStats", id),
        loadRows(GameFootballDefensiveStatsDocument, "footballDefensiveStats", id),
        loadRows(GameFootballSpecialTeamsStatsDocument, "footballSpecialTeamsStats", id),
      ]);
      return {
        footballOffensiveStats,
        footballDefensiveStats,
        footballSpecialTeamsStats,
      };
    }
    default:
      sportType satisfies never;
      return {};
  }
}
