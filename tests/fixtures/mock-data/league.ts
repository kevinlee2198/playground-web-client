import type { LeaguePageQuery } from "@/features/league/league-page.generated";
import type { LeagueRowFragment } from "@/features/league/my-leagues.generated";
import type { MyLeaguesQuery } from "@/features/league/reads/my-leagues.generated";
import type { SeasonGamesQuery } from "@/features/league/reads/season-games.generated";
import type { SeasonGameFragment } from "@/features/league/season-games.generated";
import type { StandingsRowFragment } from "@/features/league/standings-table.generated";
import type { TeamPageQuery } from "@/features/league/team-page.generated";
import { mockEnd, startInNewYork } from "./games";

type SeasonGameSide = SeasonGameFragment["sides"][number];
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
    timezone: "America/New_York",
    viewerMember: null,
    canLeave: false,
    canInvite: false,
    canAddMember: false,
    currentSeason: { id: "71" },
    seasons: { edges: [{ node: { id: "71", name: "Autumn 2026" } }] },
    ...overrides,
  };
}

type LeagueOfTeam = NonNullable<TeamPageQuery["league"]>;

export function mockTeam(
  overrides: Partial<NonNullable<LeagueOfTeam["team"]>> = {},
): LeagueOfTeam {
  return {
    id: "7",
    name: "Autumn League",
    timezone: "America/New_York",
    team: {
      id: "9",
      name: "Reds",
      color: "#d02020",
      season: { id: "71", name: "Autumn 2026" },
      ...overrides,
    },
  };
}

export function mockLeagueRow(overrides: Partial<LeagueRowFragment> = {}): LeagueRowFragment {
  return {
    id: "7",
    name: "Autumn League",
    sportType: "SOCCER",
    currentSeason: { name: "Autumn 2026" },
    ...overrides,
  };
}

export function mockMyLeagues(
  leagues: LeagueRowFragment[] = [mockLeagueRow()],
  endCursor: string | null = null,
): MyLeaguesQuery["myLeagues"] {
  return {
    edges: leagues.map((node) => ({ node })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

export function mockSide(name: string | null, points: number | null = null): SeasonGameSide {
  return {
    id: `side-${name}`,
    name,
    score: points === null ? null : { __typename: "PointsScore", points },
  };
}

export function mockSeasonGame({
  startDate = "2027-01-06T00:00:00Z",
  ...overrides
}: Partial<SeasonGameFragment> = {}): SeasonGameFragment {
  const { gameStatus = "SCHEDULED", sides = [mockSide("Reds"), mockSide("Blues")] } = overrides;
  return {
    id: "game-1",
    ...startInNewYork(startDate),
    startDay: null,
    gameStatus,
    ...mockEnd({ gameStatus, sides }),
    participationType: "TEAM",
    sides,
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
