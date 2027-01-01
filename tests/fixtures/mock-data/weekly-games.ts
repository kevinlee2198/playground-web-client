import type { WeeklyGamesQuery } from "@/features/group/reads/weekly-games.generated";
import type { WeeklyGameFragment } from "@/features/group/weekly-game/weekly-game.generated";
import type { GameAnswer } from "@/graphql/enums.generated";

type ComingGame = WeeklyGameFragment["comingGames"][number];

export function mockComingGame(
  id: string,
  day: string,
  answer: GameAnswer | null = null,
  overrides: Partial<ComingGame> = {},
): ComingGame {
  return {
    id,
    revision: 1,
    gameStatus: "SCHEDULED",
    localStart: `${day}T19:00`,
    viewerAthlete: answer && { answer },
    ...overrides,
  };
}

export function mockWeeklyGame(overrides: Partial<WeeklyGameFragment> = {}): WeeklyGameFragment {
  return {
    id: "series-1",
    name: "Thursday run",
    sportType: "BASKETBALL",
    everyWeeks: 1,
    days: ["THURSDAY"],
    firstDay: "2031-01-02",
    lastDay: null,
    viewerAlwaysIn: false,
    canAlwaysIn: true,
    canUpdate: false,
    comingGames: [mockComingGame("date-1", "2031-01-09"), mockComingGame("date-2", "2031-01-16")],
    regulars: [],
    ...overrides,
  };
}

export function mockWeeklyGames(
  weeklyGames: WeeklyGameFragment[] = [],
): NonNullable<WeeklyGamesQuery["group"]>["gameSeries"] {
  return { edges: weeklyGames.map((node) => ({ node })) };
}
