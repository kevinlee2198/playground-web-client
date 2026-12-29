import type { GamesQueryVariables } from "@/features/find-games/reads/games.generated";
import { GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";

const DAY_MS = 24 * 60 * 60 * 1000;

export function comingGamesAt(venueId: string): GamesQueryVariables {
  return {
    input: {
      venueId,
      gameStatuses: [GameStatus.SCHEDULED, GameStatus.IN_PROGRESS],
      startAfter: new Date(Date.now() - DAY_MS).toISOString(),
    },
    sort: [{ field: GameSortField.START_DATE, direction: SortDirection.ASC }],
  };
}
