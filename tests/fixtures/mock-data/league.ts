import type { LeaguePageQuery } from "@/app/[locale]/league/[id]/(public)/league-page.generated";
import type { SeasonGamesQuery } from "@/app/api/read/season-games/season-games.generated";
import type { SeasonGameFragment } from "@/components/league/season-games.generated";
import type { StandingsRowFragment } from "@/components/league/standings-table.generated";
import { startInNewYork } from "./games";

type SeasonGameSide = SeasonGameFragment["participants"]["edges"][number]["node"];
type SeasonGamesPage = NonNullable<
  NonNullable<SeasonGamesQuery["league"]>["season"]
>["games"];

export function mockLeague(
  overrides: Partial<NonNullable<LeaguePageQuery["league"]>> = {},
): NonNullable<LeaguePageQuery["league"]> {
  return {
    id: "7",
    name: "Autumn League",
    sportType: "SOCCER",
    currentSeason: { id: "71" },
    seasons: { edges: [{ node: { id: "71", name: "Autumn 2026" } }] },
    ...overrides,
  };
}

export function mockSide(name: string | null, points: number | null = null): SeasonGameSide {
  return {
    __typename: "TeamInstance",
    id: `side-${name}`,
    name,
    score: points === null ? null : { __typename: "PointsScore", points },
  };
}

export function mockSeasonGame({
  startDate = "2027-01-06T00:00:00Z",
  sides = [mockSide("Reds"), mockSide("Blues")],
  ...overrides
}: Partial<SeasonGameFragment> & { sides?: SeasonGameSide[] } = {}): SeasonGameFragment {
  return {
    id: "game-1",
    ...startInNewYork(startDate),
    startDay: null,
    gameStatus: "SCHEDULED",
    participants: { edges: sides.map((node) => ({ node })) },
    ...overrides,
  };
}

export function mockSeasonGames(
  games: SeasonGameFragment[] = [mockSeasonGame()],
  endCursor: string | null = null,
): SeasonGamesPage {
  return {
    edges: games.map((node) => ({ node })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

export function mockStandingsRow(
  name: string,
  overrides: Partial<StandingsRowFragment> = {},
): StandingsRowFragment {
  return {
    rank: 1,
    team: { id: `team-${name}`, name },
    gamesPlayed: 0,
    wins: 0,
    ties: 0,
    losses: 0,
    winPct: null,
    ...overrides,
  };
}
