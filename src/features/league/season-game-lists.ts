import { GameSort, GameStatus } from "@/graphql/enums.generated";
import type { SeasonGamesQueryVariables } from "./reads/season-games.generated";

export type SeasonGameList = Omit<SeasonGamesQueryVariables, "after">;

export interface SeasonGamesOf {
  leagueId: string;
  seasonId: string;
  timezone: string;
  leagueTeamId?: string;
  divisionId?: string;
}

const MOST_AT_ONCE = 100;

export function seasonGameLists({
  leagueId,
  seasonId,
  timezone,
  ...narrowedTo
}: SeasonGamesOf): Record<"coming" | "underWay" | "earlier", SeasonGameList> {
  const startOfToday = Temporal.Now.zonedDateTimeISO(timezone).startOfDay().toInstant();
  const beforeToday = {
    startBefore: startOfToday.subtract({ milliseconds: 1 }).toString(),
    ...narrowedTo,
  };
  const season = { leagueId, seasonId };

  return {
    coming: {
      ...season,
      sort: GameSort.SCHEDULED_AT_ASC,
      first: 20,
      filter: { startAfter: startOfToday.toString(), ...narrowedTo },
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
