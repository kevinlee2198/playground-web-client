import { GameSort, GameStatus } from "@/graphql/enums.generated";
import type { SeasonGamesQueryVariables } from "./reads/season-games.generated";

export type SeasonGameList = Omit<SeasonGamesQueryVariables, "after">;

export interface SeasonGamesOf {
  leagueId: string;
  seasonId: string;
  timezone: string;
  leagueTeamId?: string;
}

const MOST_AT_ONCE = 100;

export function seasonGameLists({
  leagueId,
  seasonId,
  timezone,
  leagueTeamId,
}: SeasonGamesOf): Record<"coming" | "underWay" | "earlier", SeasonGameList> {
  const startOfToday = Temporal.Instant.fromEpochMilliseconds(Date.now())
    .toZonedDateTimeISO(timezone)
    .startOfDay()
    .toInstant();
  const beforeToday = {
    startBefore: startOfToday.subtract({ milliseconds: 1 }).toString(),
    leagueTeamId,
  };
  const season = { leagueId, seasonId };

  return {
    coming: {
      ...season,
      sort: GameSort.SCHEDULED_AT_ASC,
      first: 20,
      filter: { startAfter: startOfToday.toString(), leagueTeamId },
    },
    underWay: {
      ...season,
      sort: GameSort.SCHEDULED_AT_ASC,
      first: MOST_AT_ONCE,
      filter: { ...beforeToday, statuses: [GameStatus.IN_PROGRESS] },
    },
    earlier: {
      ...season,
      sort: GameSort.SCHEDULED_AT_DESC,
      first: 20,
      filter: {
        ...beforeToday,
        statuses: Object.values(GameStatus).filter((status) => status !== GameStatus.IN_PROGRESS),
      },
    },
  };
}
