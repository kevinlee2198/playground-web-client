import { GameSortField, SortDirection } from "@/graphql/enums.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { isKnownSport, type StatusChoice, StatusChoices, StatusesByChoice } from "@/lib/constants";
import type { GameSortParams } from "@/lib/types/game";

export const GameListSortFields = [GameSortField.START_DATE, GameSortField.GAME_STATUS] as const;

export interface GameListSearch {
  filters: GameFilterInput;
  statusChoice: StatusChoice | null;
  myGamesFilter: string | undefined;
  sort: GameSortParams & { field: (typeof GameListSortFields)[number] };
}

export function gameListSearchOf(
  queryParams: Record<string, string | string[] | undefined>,
): GameListSearch {
  const statusChoice =
    StatusChoices.find((choice) => choice === queryParams.gameStatus) ?? null;

  return {
    filters: {
      startAfter:
        typeof queryParams.startAfter === "string" && queryParams.startAfter
          ? queryParams.startAfter
          : undefined,
      startBefore:
        typeof queryParams.startBefore === "string" && queryParams.startBefore
          ? queryParams.startBefore
          : undefined,
      sportType: isKnownSport(queryParams.sportType) ? queryParams.sportType : undefined,
      gameStatuses: statusChoice ? StatusesByChoice[statusChoice] : undefined,
      myGames: queryParams.myGames === "true" ? true : undefined,
      invitedToMe: queryParams.invitedToMe === "true" ? true : undefined,
    },
    statusChoice,
    myGamesFilter:
      typeof queryParams.myGamesFilter === "string" ? queryParams.myGamesFilter : undefined,
    sort: {
      field:
        GameListSortFields.find((field) => field === queryParams.sortField) ??
        GameSortField.START_DATE,
      direction:
        Object.values(SortDirection).find((direction) => direction === queryParams.sortDir) ??
        SortDirection.DESC,
    },
  };
}
