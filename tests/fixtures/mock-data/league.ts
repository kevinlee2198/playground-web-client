import type { LeaguePageQuery } from "@/features/league/league-page.generated";
import type { LeagueRowFragment } from "@/features/league/my-leagues.generated";
import type { MyLeaguesQuery } from "@/features/league/reads/my-leagues.generated";
import type { SeasonGamesQuery } from "@/features/league/reads/season-games.generated";
import type { SeasonTeamsQuery } from "@/features/league/reads/season-teams.generated";
import type { SeasonGameFragment } from "@/features/league/season-games.generated";
import type { SeasonTeamFragment } from "@/features/league/season-teams.generated";
import type { ScheduleDraftRowFragment } from "@/features/league/schedule/schedule-draft.generated";
import type { SchedulePageQuery } from "@/features/league/schedule/schedule-page.generated";
import type {
  SeasonTableFragment,
  StandingsRowFragment,
} from "@/features/league/standings-table.generated";
import type { TeamPageQuery, TeamRecordsQuery } from "@/features/league/team-page.generated";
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
    statEntryMode: "SELF_REPORT",
    viewerMember: null,
    canUpdate: false,
    canLeave: false,
    canInvite: false,
    canAddMember: false,
    currentSeason: { id: "71" },
    seasons: { edges: [{ node: mockSeason() }] },
    ...overrides,
  };
}

type Season = NonNullable<LeaguePageQuery["league"]>["seasons"]["edges"][number]["node"];

export function mockSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: "71",
    name: "Autumn 2026",
    canUpdate: false,
    canAddTeams: false,
    canAddDivisions: false,
    divisions: [],
    ...overrides,
  };
}

type ScheduleLeague = NonNullable<SchedulePageQuery["league"]>;
type ScheduleSeason = ScheduleLeague["seasons"]["edges"][number]["node"];

export function mockScheduleSeason(overrides: Partial<ScheduleSeason> = {}): ScheduleSeason {
  return {
    id: "71",
    name: "Autumn 2026",
    canUpdate: true,
    canPublishSchedule: true,
    divisions: [],
    ...overrides,
  };
}

export function mockScheduleLeague(
  seasons: ScheduleSeason[] = [mockScheduleSeason()],
  overrides: Partial<ScheduleLeague> = {},
): ScheduleLeague {
  return {
    id: "7",
    name: "Autumn League",
    timezone: "America/New_York",
    currentSeason: { id: "71" },
    seasons: { edges: seasons.map((node) => ({ node })) },
    ...overrides,
  };
}

export function mockSeasonTeam(overrides: Partial<SeasonTeamFragment> = {}): SeasonTeamFragment {
  return {
    id: "1",
    name: "Reds",
    color: null,
    division: null,
    captain: null,
    canUpdate: false,
    canMove: false,
    canDelete: false,
    canInvite: false,
    ...overrides,
  };
}

export function mockSeasonTeams(
  teams: SeasonTeamFragment[],
  endCursor: string | null = null,
): NonNullable<NonNullable<SeasonTeamsQuery["league"]>["season"]> {
  return {
    teams: {
      edges: teams.map((node) => ({ node })),
      pageInfo: { hasNextPage: endCursor !== null, endCursor },
    },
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

export function mockSide(
  name: string | null,
  points: number | null = null,
  division: { id: string; name: string } | null = null,
): SeasonGameSide {
  return {
    id: `side-${name}`,
    name,
    leagueTeam: { division },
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
    kind: "REGULAR",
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

export function mockDraftGame(
  home: string,
  away: string,
  overrides: Partial<ScheduleDraftRowFragment> = {},
): ScheduleDraftRowFragment {
  return {
    homeTeam: { id: `team-${home}`, name: home },
    awayTeam: { id: `team-${away}`, name: away },
    localStart: "2031-01-07T19:00",
    court: null,
    ...overrides,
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
    points: 0,
    winPct: null,
    scoreFor: 0,
    scoreAgainst: 0,
    aheadBy: null,
    ...overrides,
  };
}

type TeamRecordRow = NonNullable<
  NonNullable<TeamRecordsQuery["league"]>["season"]
>["tables"][number]["rows"][number];

export function mockTeamRecord(
  teamId: string,
  overrides: Partial<TeamRecordRow> = {},
): TeamRecordRow {
  return { team: { id: teamId }, rank: 1, wins: 0, ties: 0, losses: 0, gamesPlayed: 0, ...overrides };
}

export function mockSeasonTable(
  rows: StandingsRowFragment[],
  division: SeasonTableFragment["division"] = null,
): SeasonTableFragment {
  return { division, rows };
}
