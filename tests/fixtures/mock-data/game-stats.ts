import type { BaseballPitchingStatsRowFragment } from "@/features/stats/baseball.generated";
import type { BasketballStatsRowFragment } from "@/features/stats/basketball.generated";
import type { GameStatsFragment } from "@/features/stats/game-stats.generated";
import type { SoccerStatsRowFragment } from "@/features/stats/soccer.generated";
import type { TennisStatsRowFragment } from "@/features/stats/tennis.generated";

export function mockGameStats(lists: Partial<GameStatsFragment> = {}): GameStatsFragment {
  return {
    BASKETBALL: null,
    PICKLEBALL: null,
    TENNIS: null,
    VOLLEYBALL: null,
    BASEBALL_BATTING: null,
    BASEBALL_PITCHING: null,
    BASEBALL_FIELDING: null,
    FOOTBALL_OFFENSIVE: null,
    FOOTBALL_DEFENSIVE: null,
    FOOTBALL_SPECIAL_TEAMS: null,
    SOCCER: null,
    ...lists,
  };
}

export function mockBasketballStatsRow(
  overrides?: Partial<BasketballStatsRowFragment>,
): BasketballStatsRowFragment {
  return {
    id: "1",
    version: 0,
    user: { __typename: "User", id: "user-alice" },
    points: null,
    assists: null,
    totalRebounds: null,
    offensiveRebounds: null,
    defensiveRebounds: null,
    steals: null,
    blocks: null,
    turnovers: null,
    personalFouls: null,
    fieldGoalsMade: null,
    fieldGoalsAttempted: null,
    fieldGoalPercentage: null,
    threePointersMade: null,
    threePointersAttempted: null,
    threePointerPercentage: null,
    twoPointersMade: null,
    twoPointersAttempted: null,
    twoPointerPercentage: null,
    freeThrowsMade: null,
    freeThrowsAttempted: null,
    freeThrowPercentage: null,
    ...overrides,
  };
}

export function mockSoccerStatsRow(
  overrides?: Partial<SoccerStatsRowFragment>,
): SoccerStatsRowFragment {
  return {
    id: "1",
    version: 0,
    user: { __typename: "User", id: "user-alice" },
    goals: null,
    assists: null,
    shots: null,
    shotsOnTarget: null,
    saves: null,
    yellowCards: null,
    redCards: null,
    ...overrides,
  };
}

export function mockTennisStatsRow(
  overrides?: Partial<TennisStatsRowFragment>,
): TennisStatsRowFragment {
  return {
    id: "1",
    version: 0,
    user: { __typename: "User", id: "user-alice" },
    aces: null,
    doubleFaults: null,
    firstServesIn: null,
    firstServeAttempts: null,
    firstServePointsWon: null,
    firstServePointsPlayed: null,
    secondServePointsWon: null,
    secondServePointsPlayed: null,
    breakPointsConverted: null,
    breakPointOpportunities: null,
    breakPointsSaved: null,
    breakPointsFaced: null,
    returnPointsWon: null,
    returnPointsPlayed: null,
    winners: null,
    unforcedErrors: null,
    totalPointsWon: null,
    ...overrides,
  };
}

export function mockBaseballPitchingStatsRow(
  overrides?: Partial<BaseballPitchingStatsRowFragment>,
): BaseballPitchingStatsRowFragment {
  return {
    id: "1",
    version: 0,
    user: { __typename: "User", id: "user-alice" },
    strikeouts: null,
    inningsPitched: null,
    hitsAllowed: null,
    runsAllowed: null,
    earnedRuns: null,
    era: null,
    walks: null,
    homeRunsAllowed: null,
    hitBatsmen: null,
    wildPitches: null,
    pitchCount: null,
    win: null,
    loss: null,
    creditedSave: null,
    ...overrides,
  };
}
