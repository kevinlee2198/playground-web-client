import type { PickleballScoringType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";

export const GAME_RULES = [
  "bestOf",
  "pointsPerGame",
  "pointsPerSet",
  "pointsPerFinalSet",
  "scoringType",
  "winByTwo",
  "tiebreakFinalSet",
  "periods",
  "innings",
] as const;

export type GameRule = (typeof GAME_RULES)[number];

export interface GameRules {
  bestOf?: number | null;
  pointsPerGame?: number | null;
  pointsPerSet?: number | null;
  pointsPerFinalSet?: number | null;
  scoringType?: PickleballScoringType | null;
  winByTwo?: boolean | null;
  tiebreakFinalSet?: boolean | null;
  periods?: number | null;
  innings?: number | null;
}

export function rulesOf(metadata: GameMetadataFragment): GameRules {
  switch (metadata.__typename) {
    case "BaseballGameMetadata":
      return { innings: metadata.innings };
    case "BasketballGameMetadata":
    case "FootballGameMetadata":
      return { periods: metadata.periods };
    case "TennisGameMetadata":
      return { bestOf: metadata.tennisBestOf, tiebreakFinalSet: metadata.tiebreakFinalSet };
    case "PickleballGameMetadata":
      return {
        bestOf: metadata.pickleballBestOf,
        pointsPerGame: metadata.pointsPerGame,
        scoringType: metadata.scoringType,
        winByTwo: metadata.winByTwo,
      };
    case "VolleyballGameMetadata":
      return {
        bestOf: metadata.volleyballBestOf,
        pointsPerSet: metadata.pointsPerSet,
        pointsPerFinalSet: metadata.pointsPerFinalSet,
        winByTwo: metadata.winByTwo,
      };
    default:
      metadata satisfies never;
      return {};
  }
}
