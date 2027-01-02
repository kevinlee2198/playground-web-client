import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  LeaguePageDocument,
  OwnTeamsDocument,
  SeasonTablesDocument,
  type LeaguePageQuery,
  type OwnTeamFragment,
} from "@/features/league/league-page.generated";
import { SeasonTeamsDocument } from "@/features/league/reads/season-teams.generated";
import {
  SeasonGamesDocument,
  type SeasonGamesQueryVariables,
} from "@/features/league/reads/season-games.generated";
import type { SeasonGameFragment } from "@/features/league/season-games.generated";
import type { SeasonTeamFragment } from "@/features/league/season-teams.generated";
import { ScheduleLinkDocument } from "@/features/league/schedule/schedule-link.generated";
import { SchedulePageDocument } from "@/features/league/schedule/schedule-page.generated";
import { TeamPageDocument, TeamRecordsDocument } from "@/features/league/team-page.generated";
import type { SeasonTableFragment } from "@/features/league/standings-table.generated";
import { answer } from "./graphql-mock";
import {
  mockLeague,
  mockScheduleLeague,
  mockScheduleSeason,
  mockSeasonGame,
  mockSeasonGames,
  mockSeasonTable,
  mockSeasonTeam,
  mockSeasonTeams,
  mockStandingsRow,
  mockTeam,
  mockTeamRecord,
} from "./mock-data/league";

export function answerLeague(
  next: NextFixture,
  overrides?: Partial<NonNullable<LeaguePageQuery["league"]>>,
) {
  next.onFetch(answer(LeaguePageDocument, () => ({ data: { league: mockLeague(overrides) } })));
  answerOwnTeams(next, []);
  answerScheduleLink(next, () => false);
}

export function answerScheduleLink(next: NextFixture, canPublish: () => boolean) {
  next.onFetch(
    answer(
      ScheduleLinkDocument,
      () => ({
        data: { league: { season: { canPublishSchedule: canPublish(), divisions: [] } } },
      }),
      { optional: true },
    ),
  );
}

export function answerOwnTeams(next: NextFixture, teams: OwnTeamFragment[]) {
  next.onFetch(
    answer(OwnTeamsDocument, () => ({ data: { league: { viewerMember: { teams } } } }), {
      optional: true,
    }),
  );
}

export function answerSchedulePage(
  next: NextFixture,
  teams: SeasonTeamFragment[],
  season?: Parameters<typeof mockScheduleSeason>[0],
) {
  const league = mockScheduleLeague([mockScheduleSeason(season)]);
  next.onFetch(answer(SchedulePageDocument, () => ({ data: { league } })));
  answerSeasonTeams(next, () => teams);
}

export function answerTeam(next: NextFixture, overrides?: Parameters<typeof mockTeam>[0]) {
  next.onFetch(answer(TeamPageDocument, () => ({ data: { league: mockTeam(overrides) } })));
}

export function answerRecord(next: NextFixture) {
  const rows = [
    mockTeamRecord("8", { wins: 4, gamesPlayed: 4 }),
    mockTeamRecord("9", { rank: 2, wins: 3, losses: 1, gamesPlayed: 4 }),
  ];
  const tables = [{ division: null, rows }];
  next.onFetch(answer(TeamRecordsDocument, () => ({ data: { league: { season: { tables } } } })));
}

type GameListName = "coming" | "underWay" | "earlier";

export function askedList({ filter }: SeasonGamesQueryVariables): GameListName {
  if (filter.startAfter) return "coming";
  return filter.statuses?.length === 1 ? "underWay" : "earlier";
}

export function answerSeasonGames(
  next: NextFixture,
  lists: Partial<Record<GameListName, SeasonGameFragment[]>> = { coming: [mockSeasonGame()] },
) {
  next.onFetch(
    answer(SeasonGamesDocument, (variables) => ({
      data: { league: { season: { games: mockSeasonGames(lists[askedList(variables)] ?? []) } } },
    })),
  );
}

export function answerSeasonTeams(
  next: NextFixture,
  teamsOf: (seasonId: string) => SeasonTeamFragment[],
) {
  next.onFetch(
    answer(SeasonTeamsDocument, ({ seasonId, forMembers }) => {
      const teams = teamsOf(seasonId).map((team) => {
        const { id, name, color, division } = team;
        return forMembers ? team : { id, name, color, division };
      });
      return { data: { league: { season: mockSeasonTeams(teams) } } };
    }),
  );
}

const ANSWERS = {
  games: answerSeasonGames,
  tables: (next: NextFixture, tables: SeasonTableFragment[]) =>
    next.onFetch(
      answer(SeasonTablesDocument, () => ({ data: { league: { season: { tables } } } })),
    ),
  teams: (next: NextFixture, teams: SeasonTeamFragment[]) =>
    answerSeasonTeams(next, () => teams),
};

interface Season {
  games?: SeasonGameFragment[];
  tables?: SeasonTableFragment[];
  teams?: SeasonTeamFragment[];
}

export function answerSeason(
  next: NextFixture,
  {
    games = [mockSeasonGame()],
    tables = [mockSeasonTable([mockStandingsRow("Reds"), mockStandingsRow("Blues")])],
    teams = [
      mockSeasonTeam({ id: "1", name: "Reds", color: "#d02020" }),
      mockSeasonTeam({ id: "2", name: "Blues" }),
    ],
  }: Season = {},
  except?: keyof typeof ANSWERS,
) {
  if (except !== "games") ANSWERS.games(next, { coming: games });
  if (except !== "tables") ANSWERS.tables(next, tables);
  if (except !== "teams") ANSWERS.teams(next, teams);
}
