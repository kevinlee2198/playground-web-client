import {
  baseballBattingStatsDefinition,
  baseballFieldingStatsDefinition,
  baseballPitchingStatsDefinition,
} from "@/lib/stats/baseball";
import { basketballStatsDefinition } from "@/lib/stats/basketball";
import type { StatsDefinition } from "@/lib/stats/definition";
import {
  footballDefensiveStatsDefinition,
  footballOffensiveStatsDefinition,
  footballSpecialTeamsStatsDefinition,
} from "@/lib/stats/football";
import { pickleballStatsDefinition } from "@/lib/stats/pickleball";
import { soccerStatsDefinition } from "@/lib/stats/soccer";
import { tennisStatsDefinition } from "@/lib/stats/tennis";
import { volleyballStatsDefinition } from "@/lib/stats/volleyball";
import type { UserRef } from "@/lib/types/game";
import type { StatsNode, UserStatsRow } from "@/lib/types/stats/base";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { SortableStatsGrid } from "../../helpers/sortable-stats-grid";
import { CATEGORY_KEYS } from "../../helpers/stat-fields";

const ALICE: UserRef = {
  __typename: "User",
  id: "7",
  displayName: "Alice Example",
  username: "alice",
  profilePicture: null,
};

type Fixture = "values" | "nulls" | "zeros";

interface Expected<T> {
  defaultSort: string | null;
  headers: string[];
  sortable: string[];
  rows: Record<Fixture, [T, string[]]>;
}

function tableCase<T extends StatsNode>(
  name: string,
  definition: StatsDefinition<T>,
  expected: Expected<UserStatsRow<T>>,
) {
  return {
    name,
    definition,
    expected,
    renderFixture: (fixture: Fixture) =>
      renderWithMessages(
        <SortableStatsGrid
          definition={definition}
          labelledBy="team"
          players={[ALICE]}
          onlyGuests={false}
          stats={[expected.rows[fixture][0]]}
          viewer={{ userId: null, enterStats: true, enterOwnStats: false }}
        />,
      ),
    cellsOf: (fixture: Fixture) => expected.rows[fixture][1],
  };
}

const CASES = [
  tableCase("basketball", basketballStatsDefinition, {
    defaultSort: "points",
    headers: ["Player", "PTS", "AST", "REB", "OREB", "DREB", "STL", "BLK", "TO", "PF", "FG", "FG%", "2PT", "2PT%", "3PT", "3PT%", "FT", "FT%"],
    sortable: ["PTS", "AST", "REB", "STL", "BLK"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, points: 3, assists: 6, totalRebounds: 9, offensiveRebounds: 12, defensiveRebounds: 15, steals: 18, blocks: 21, turnovers: 24, personalFouls: 27, fieldGoalsMade: 30, fieldGoalsAttempted: 33, fieldGoalPercentage: 0.4567, threePointersMade: 39, threePointersAttempted: 42, threePointerPercentage: 0.3333, twoPointersMade: 48, twoPointersAttempted: 51, twoPointerPercentage: 0.5, freeThrowsMade: 57, freeThrowsAttempted: 60, freeThrowPercentage: 0.8 }, ["AEAlice Example", "3", "6", "9", "12", "15", "18", "21", "24", "27", "30/33", "45.7%", "48/51", "50%", "39/42", "33.3%", "57/60", "80%"]],
      nulls: [{ id: "1", version: 0, user: ALICE, points: null, assists: null, totalRebounds: null, offensiveRebounds: null, defensiveRebounds: null, steals: null, blocks: null, turnovers: null, personalFouls: null, fieldGoalsMade: null, fieldGoalsAttempted: null, fieldGoalPercentage: null, threePointersMade: null, threePointersAttempted: null, threePointerPercentage: null, twoPointersMade: null, twoPointersAttempted: null, twoPointerPercentage: null, freeThrowsMade: null, freeThrowsAttempted: null, freeThrowPercentage: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, points: 0, assists: 0, totalRebounds: 0, offensiveRebounds: 0, defensiveRebounds: 0, steals: 0, blocks: 0, turnovers: 0, personalFouls: 0, fieldGoalsMade: 0, fieldGoalsAttempted: 0, fieldGoalPercentage: 0, threePointersMade: 0, threePointersAttempted: 0, threePointerPercentage: 0, twoPointersMade: 0, twoPointersAttempted: 0, twoPointerPercentage: 0, freeThrowsMade: 0, freeThrowsAttempted: 0, freeThrowPercentage: 0 }, ["AEAlice Example", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0/0", "0%", "0/0", "0%", "0/0", "0%", "0/0", "0%"]],
    },
  }),
  tableCase("volleyball", volleyballStatsDefinition, {
    defaultSort: "points",
    headers: ["Player", "K", "SA", "BS", "DIG", "AST", "PTS", "AE", "ATT", "HIT%", "SE", "BE", "RE"],
    sortable: ["K", "SA", "BS", "DIG", "AST", "PTS"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, kills: 13, attackErrors: 3, attackAttempts: 40, aces: 12, serviceErrors: 15, blocks: 18, blockErrors: 21, digs: 24, receptionErrors: 27, assists: 30, points: 33 }, ["AEAlice Example", "13", "12", "18", "24", "30", "33", "3", "40", "0.250", "15", "21", "27"]],
      nulls: [{ id: "1", version: 0, user: ALICE, kills: null, attackErrors: null, attackAttempts: null, aces: null, serviceErrors: null, blocks: null, blockErrors: null, digs: null, receptionErrors: null, assists: null, points: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, kills: 0, attackErrors: 0, attackAttempts: 0, aces: 0, serviceErrors: 0, blocks: 0, blockErrors: 0, digs: 0, receptionErrors: 0, assists: 0, points: 0 }, ["AEAlice Example", "0", "0", "0", "0", "0", "0", "0", "0", "", "0", "0", "0"]],
    },
  }),
  tableCase("soccer", soccerStatsDefinition, {
    defaultSort: "goals",
    headers: ["Player", "G", "A", "SV", "SOT/SH", "YC", "RC"],
    sortable: ["G", "A", "SV"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, goals: 3, assists: 6, saves: 9, shotsOnTarget: 12, shots: 15, yellowCards: 2, redCards: 1 }, ["AEAlice Example", "3", "6", "9", "12/15", "2", "1"]],
      nulls: [{ id: "1", version: 0, user: ALICE, goals: null, assists: null, saves: null, shotsOnTarget: null, shots: null, yellowCards: null, redCards: null }, ["AEAlice Example", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, goals: 0, assists: 0, saves: 0, shotsOnTarget: 0, shots: 0, yellowCards: 0, redCards: 0 }, ["AEAlice Example", "0", "0", "0", "0/0", "0", "0"]],
    },
  }),
  tableCase("pickleball", pickleballStatsDefinition, {
    defaultSort: "pointsWon",
    headers: ["Player", "PTS", "ACE", "WIN", "FLT", "DF", "UE", "FE", "DNK", "DRV", "DRP", "LOB", "VOL", "OH"],
    sortable: ["PTS", "ACE", "WIN"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, aces: 3, faults: 6, doubleFaults: 9, pointsWon: 12, winners: 15, unforcedErrors: 18, forcedErrors: 21, dinks: 24, drives: 27, drops: 30, lobs: 33, volleys: 36, overheads: 39 }, ["AEAlice Example", "12", "3", "15", "6", "9", "18", "21", "24", "27", "30", "33", "36", "39"]],
      nulls: [{ id: "1", version: 0, user: ALICE, aces: null, faults: null, doubleFaults: null, pointsWon: null, winners: null, unforcedErrors: null, forcedErrors: null, dinks: null, drives: null, drops: null, lobs: null, volleys: null, overheads: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, aces: 0, faults: 0, doubleFaults: 0, pointsWon: 0, winners: 0, unforcedErrors: 0, forcedErrors: 0, dinks: 0, drives: 0, drops: 0, lobs: 0, volleys: 0, overheads: 0 }, ["AEAlice Example", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0"]],
    },
  }),
  tableCase("tennis", tennisStatsDefinition, {
    defaultSort: "totalPointsWon",
    headers: ["Player", "ACE", "DF", "1ST IN", "1ST%", "1ST W", "1ST W%", "2ND W", "2ND W%", "BP W", "BP W%", "BP SV", "BP SV%", "RET W", "RET W%", "WIN", "UE", "PTS"],
    sortable: ["ACE", "WIN", "PTS"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, aces: 3, doubleFaults: 6, firstServesIn: 9, firstServeAttempts: 12, firstServePointsWon: 15, firstServePointsPlayed: 18, secondServePointsWon: 21, secondServePointsPlayed: 24, breakPointsConverted: 27, breakPointOpportunities: 36, breakPointsSaved: 15, breakPointsFaced: 30, returnPointsWon: 33, returnPointsPlayed: 36, winners: 39, unforcedErrors: 42, totalPointsWon: 45 }, ["AEAlice Example", "3", "6", "9/12", "75%", "15/18", "83.3%", "21/24", "87.5%", "27/36", "75%", "15/30", "50%", "33/36", "91.7%", "39", "42", "45"]],
      nulls: [{ id: "1", version: 0, user: ALICE, aces: null, doubleFaults: null, firstServesIn: null, firstServeAttempts: null, firstServePointsWon: null, firstServePointsPlayed: null, secondServePointsWon: null, secondServePointsPlayed: null, breakPointsConverted: null, breakPointOpportunities: null, breakPointsSaved: null, breakPointsFaced: null, returnPointsWon: null, returnPointsPlayed: null, winners: null, unforcedErrors: null, totalPointsWon: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, aces: 0, doubleFaults: 0, firstServesIn: 0, firstServeAttempts: 0, firstServePointsWon: 0, firstServePointsPlayed: 0, secondServePointsWon: 0, secondServePointsPlayed: 0, breakPointsConverted: 0, breakPointOpportunities: 0, breakPointsSaved: 0, breakPointsFaced: 0, returnPointsWon: 0, returnPointsPlayed: 0, winners: 0, unforcedErrors: 0, totalPointsWon: 0 }, ["AEAlice Example", "0", "0", "0/0", "", "0/0", "", "0/0", "", "0/0", "", "0/0", "", "0/0", "", "0", "0", "0"]],
    },
  }),
  tableCase("baseballBatting", baseballBattingStatsDefinition, {
    defaultSort: "hits",
    headers: ["Player", "AB", "H", "AVG", "HR", "RBI", "R", "2B", "3B", "BB", "K", "SB", "CS", "HBP", "SAC"],
    sortable: ["H", "HR", "RBI", "R"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, atBats: 3, runs: 6, hits: 9, doubles: 12, triples: 15, homeRuns: 18, rbi: 21, walks: 24, strikeouts: 27, stolenBases: 30, caughtStealing: 33, hitByPitch: 36, sacrifices: 39, battingAverage: 0.3333 }, ["AEAlice Example", "3", "9", "0.333", "18", "21", "6", "12", "15", "24", "27", "30", "33", "36", "39"]],
      nulls: [{ id: "1", version: 0, user: ALICE, atBats: null, runs: null, hits: null, doubles: null, triples: null, homeRuns: null, rbi: null, walks: null, strikeouts: null, stolenBases: null, caughtStealing: null, hitByPitch: null, sacrifices: null, battingAverage: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, atBats: 0, runs: 0, hits: 0, doubles: 0, triples: 0, homeRuns: 0, rbi: 0, walks: 0, strikeouts: 0, stolenBases: 0, caughtStealing: 0, hitByPitch: 0, sacrifices: 0, battingAverage: 0 }, ["AEAlice Example", "0", "0", "0.000", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0"]],
    },
  }),
  tableCase("baseballPitching", baseballPitchingStatsDefinition, {
    defaultSort: "inningsPitched",
    headers: ["Player", "K", "IP", "H", "R", "ER", "ERA", "BB", "HR", "HB", "WP", "PC", "W", "L", "SV"],
    sortable: ["K", "IP"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, inningsPitched: 6.1, hitsAllowed: 6, runsAllowed: 9, earnedRuns: 12, walks: 15, strikeouts: 18, homeRunsAllowed: 21, hitBatsmen: 24, wildPitches: 27, pitchCount: 30, win: true, loss: false, creditedSave: null, era: 3.4567 }, ["AEAlice Example", "18", "6.1", "6", "9", "12", "3.46", "15", "21", "24", "27", "30", "✓", "", ""]],
      nulls: [{ id: "1", version: 0, user: ALICE, inningsPitched: null, hitsAllowed: null, runsAllowed: null, earnedRuns: null, walks: null, strikeouts: null, homeRunsAllowed: null, hitBatsmen: null, wildPitches: null, pitchCount: null, win: null, loss: null, creditedSave: null, era: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, inningsPitched: 0, hitsAllowed: 0, runsAllowed: 0, earnedRuns: 0, walks: 0, strikeouts: 0, homeRunsAllowed: 0, hitBatsmen: 0, wildPitches: 0, pitchCount: 0, win: false, loss: false, creditedSave: false, era: 0 }, ["AEAlice Example", "0", "0", "0", "0", "0", "0.00", "0", "0", "0", "0", "0", "", "", ""]],
    },
  }),
  tableCase("baseballFielding", baseballFieldingStatsDefinition, {
    defaultSort: "putouts",
    headers: ["Player", "PO", "A", "E", "FPCT"],
    sortable: ["PO", "A"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, putouts: 3, assists: 6, errors: 9, fieldingPercentage: 0.95 }, ["AEAlice Example", "3", "6", "9", "0.950"]],
      nulls: [{ id: "1", version: 0, user: ALICE, putouts: null, assists: null, errors: null, fieldingPercentage: null }, ["AEAlice Example", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, putouts: 0, assists: 0, errors: 0, fieldingPercentage: 0 }, ["AEAlice Example", "0", "0", "0", "0.000"]],
    },
  }),
  tableCase("footballOffensive", footballOffensiveStatsDefinition, {
    defaultSort: "passingYards",
    headers: ["Player", "CMP", "CMP%", "PASS YDS", "RUSH YDS", "REC YDS", "PASS TD", "RUSH TD", "REC TD", "INT", "SCK", "SCK YDS", "CAR", "REC", "TGT", "FUM", "LOST"],
    sortable: ["PASS YDS", "RUSH YDS", "REC YDS", "PASS TD", "RUSH TD", "REC TD"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, completions: 7, passAttempts: 30, passingYards: 9, passingTouchdowns: 12, interceptionsThrown: 15, sacksTaken: 18, sackYardsLost: 21, rushAttempts: 24, rushingYards: 27, rushingTouchdowns: 30, fumbles: 33, fumblesLost: 36, receptions: 39, targets: 42, receivingYards: 45, receivingTouchdowns: 48 }, ["AEAlice Example", "7/30", "23.3%", "9", "27", "45", "12", "30", "48", "15", "18", "21", "24", "39", "42", "33", "36"]],
      nulls: [{ id: "1", version: 0, user: ALICE, completions: null, passAttempts: null, passingYards: null, passingTouchdowns: null, interceptionsThrown: null, sacksTaken: null, sackYardsLost: null, rushAttempts: null, rushingYards: null, rushingTouchdowns: null, fumbles: null, fumblesLost: null, receptions: null, targets: null, receivingYards: null, receivingTouchdowns: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, completions: 0, passAttempts: 0, passingYards: 0, passingTouchdowns: 0, interceptionsThrown: 0, sacksTaken: 0, sackYardsLost: 0, rushAttempts: 0, rushingYards: 0, rushingTouchdowns: 0, fumbles: 0, fumblesLost: 0, receptions: 0, targets: 0, receivingYards: 0, receivingTouchdowns: 0 }, ["AEAlice Example", "0/0", "", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0"]],
    },
  }),
  tableCase("footballDefensive", footballDefensiveStatsDefinition, {
    defaultSort: "soloTackles",
    headers: ["Player", "TOT", "SOLO", "AST", "SCK", "INT", "FF", "TFL", "PD", "INT YDS", "INT TD", "FR", "FR YDS", "FR TD", "SAF"],
    sortable: ["SOLO", "SCK", "INT", "FF"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, soloTackles: 3, assistedTackles: 6, sacks: 9, tacklesForLoss: 12, passesDefended: 15, interceptions: 18, interceptionReturnYards: 21, interceptionReturnTouchdowns: 24, forcedFumbles: 27, fumbleRecoveries: 30, fumbleReturnYards: 33, fumbleReturnTouchdowns: 36, safeties: 39 }, ["AEAlice Example", "9", "3", "6", "9", "18", "27", "12", "15", "21", "24", "30", "33", "36", "39"]],
      nulls: [{ id: "1", version: 0, user: ALICE, soloTackles: null, assistedTackles: null, sacks: null, tacklesForLoss: null, passesDefended: null, interceptions: null, interceptionReturnYards: null, interceptionReturnTouchdowns: null, forcedFumbles: null, fumbleRecoveries: null, fumbleReturnYards: null, fumbleReturnTouchdowns: null, safeties: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, soloTackles: 0, assistedTackles: 0, sacks: 0, tacklesForLoss: 0, passesDefended: 0, interceptions: 0, interceptionReturnYards: 0, interceptionReturnTouchdowns: 0, forcedFumbles: 0, fumbleRecoveries: 0, fumbleReturnYards: 0, fumbleReturnTouchdowns: 0, safeties: 0 }, ["AEAlice Example", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0"]],
    },
  }),
  tableCase("footballSpecialTeams", footballSpecialTeamsStatsDefinition, {
    defaultSort: null,
    headers: ["Player", "FG", "FG%", "LNG", "XP", "PUNTS", "YDS", "AVG", "LNG", "PR", "PR YDS", "PR TD", "KR", "KR YDS", "KR TD"],
    sortable: ["PR TD", "KR TD"],
    rows: {
      values: [{ id: "1", version: 0, user: ALICE, fieldGoalsMade: 3, fieldGoalsAttempted: 6, longestFieldGoal: 9, extraPointsMade: 12, extraPointsAttempted: 15, punts: 4, puntYards: 171, longestPunt: 24, puntReturns: 27, puntReturnYards: 30, puntReturnTouchdowns: 33, kickReturns: 36, kickReturnYards: 39, kickReturnTouchdowns: 42 }, ["AEAlice Example", "3/6", "50%", "9", "12/15", "4", "171", "42.8", "24", "27", "30", "33", "36", "39", "42"]],
      nulls: [{ id: "1", version: 0, user: ALICE, fieldGoalsMade: null, fieldGoalsAttempted: null, longestFieldGoal: null, extraPointsMade: null, extraPointsAttempted: null, punts: null, puntYards: null, longestPunt: null, puntReturns: null, puntReturnYards: null, puntReturnTouchdowns: null, kickReturns: null, kickReturnYards: null, kickReturnTouchdowns: null }, ["AEAlice Example", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]],
      zeros: [{ id: "1", version: 0, user: ALICE, fieldGoalsMade: 0, fieldGoalsAttempted: 0, longestFieldGoal: 0, extraPointsMade: 0, extraPointsAttempted: 0, punts: 0, puntYards: 0, longestPunt: 0, puntReturns: 0, puntReturnYards: 0, puntReturnTouchdowns: 0, kickReturns: 0, kickReturnYards: 0, kickReturnTouchdowns: 0 }, ["AEAlice Example", "0/0", "", "0", "0/0", "0", "0", "", "0", "0", "0", "0", "0", "0", "0"]],
    },
  }),
];

function cellTexts(row: HTMLElement): string[] {
  const cells = Array.from(row.children, (cell) => cell.textContent);
  return screen
    .getAllByRole<HTMLTableCellElement>("columnheader")
    .map(({ colSpan }) => cells.splice(0, colSpan).join(""));
}

it("has a case for every category", () => {
  const categories = CASES.map(({ definition }) => definition.category);

  expect(categories.toSorted()).toEqual(CATEGORY_KEYS.toSorted());
});

describe.each(CASES)("$name stats definition", ({ definition, expected, renderFixture, cellsOf }) => {
  it("renders its translated headers in order, the sortable ones as buttons", () => {
    renderFixture("values");

    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((header) => header.textContent)).toEqual(expected.headers);
    expect(
      headers
        .filter((header) => within(header).queryByRole("button") !== null)
        .map((header) => header.textContent),
    ).toEqual(expected.sortable);
  });

  it.each(["values", "nulls", "zeros"] as const)("renders a row of %s", (fixture) => {
    renderFixture(fixture);

    expect(cellTexts(screen.getAllByRole("row")[1])).toEqual(cellsOf(fixture));
  });

  it("sorts by its default stat", () => {
    expect(definition.defaultSort).toBe(expected.defaultSort);
  });
});
