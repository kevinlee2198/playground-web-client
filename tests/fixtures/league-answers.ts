import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  LeaguePageDocument,
  SeasonStandingsDocument,
  SeasonTeamsDocument,
  type LeaguePageQuery,
} from "@/app/[locale]/league/[id]/(public)/league-page.generated";
import { SeasonGamesDocument } from "@/app/api/read/season-games/season-games.generated";
import type { SeasonGameFragment } from "@/components/league/season-games.generated";
import type { SeasonTeamFragment } from "@/components/league/season-teams.generated";
import type { StandingsRowFragment } from "@/components/league/standings-table.generated";
import { answer } from "./graphql-mock";
import { mockLeague, mockSeasonGame, mockSeasonGames, mockStandingsRow } from "./mock-data/league";

export function answerLeague(
  next: NextFixture,
  overrides?: Partial<NonNullable<LeaguePageQuery["league"]>>,
) {
  next.onFetch(answer(LeaguePageDocument, () => ({ data: { league: mockLeague(overrides) } })));
}

const ANSWERS = {
  games: (next: NextFixture, games: SeasonGameFragment[]) =>
    next.onFetch(
      answer(SeasonGamesDocument, () => ({
        data: { league: { season: { games: mockSeasonGames(games) } } },
      })),
    ),
  standings: (next: NextFixture, standings: StandingsRowFragment[]) =>
    next.onFetch(
      answer(SeasonStandingsDocument, () => ({ data: { league: { season: { standings } } } })),
    ),
  teams: (next: NextFixture, teams: SeasonTeamFragment[]) =>
    next.onFetch(
      answer(SeasonTeamsDocument, () => ({
        data: { league: { season: { teams: { edges: teams.map((node) => ({ node })) } } } },
      })),
    ),
};

interface Season {
  games?: SeasonGameFragment[];
  standings?: StandingsRowFragment[];
  teams?: SeasonTeamFragment[];
}

export function answerSeason(
  next: NextFixture,
  {
    games = [mockSeasonGame()],
    standings = [mockStandingsRow("Reds"), mockStandingsRow("Blues")],
    teams = [
      { id: "1", name: "Reds", color: "#d02020" },
      { id: "2", name: "Blues", color: null },
    ],
  }: Season = {},
  except?: keyof Season,
) {
  if (except !== "games") ANSWERS.games(next, games);
  if (except !== "standings") ANSWERS.standings(next, standings);
  if (except !== "teams") ANSWERS.teams(next, teams);
}
