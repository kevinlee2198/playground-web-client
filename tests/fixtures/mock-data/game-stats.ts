import type { BaseballPitchingStatsRowFragment } from "@/lib/stats/baseball.generated";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import type { TennisStatsRowFragment } from "@/lib/stats/tennis.generated";
import { mockUserRef } from "./games";

export function mockBasketballStatsRow(
  overrides?: Partial<BasketballStatsRowFragment>,
): BasketballStatsRowFragment {
  return {
    id: "stats-1",
    version: 0,
    user: mockUserRef("user-alice", "Alice Example"),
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

export function mockTennisStatsRow(
  overrides?: Partial<TennisStatsRowFragment>,
): TennisStatsRowFragment {
  return {
    id: "stats-1",
    version: 0,
    user: mockUserRef("user-alice", "Alice Example"),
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
    id: "stats-1",
    version: 0,
    user: mockUserRef("user-alice", "Alice Example"),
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
