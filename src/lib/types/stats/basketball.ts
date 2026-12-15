import type { GameUser, UserRef } from "@/lib/types/game";
import type { StatsNode, SaveStatsInput } from "./base";

export interface BasketballStatsNode<U extends GameUser = UserRef>
  extends StatsNode<U> {
  points: number | null;
  assists: number | null;
  totalRebounds: number | null;
  offensiveRebounds: number | null;
  defensiveRebounds: number | null;
  steals: number | null;
  blocks: number | null;
  turnovers: number | null;
  personalFouls: number | null;
  fieldGoalsMade: number | null;
  fieldGoalsAttempted: number | null;
  fieldGoalPercentage: number | null;
  threePointersMade: number | null;
  threePointersAttempted: number | null;
  threePointerPercentage: number | null;
  twoPointersMade: number | null;
  twoPointersAttempted: number | null;
  twoPointerPercentage: number | null;
  freeThrowsMade: number | null;
  freeThrowsAttempted: number | null;
  freeThrowPercentage: number | null;
}

export interface SaveBasketballStatsInput extends SaveStatsInput {
  assists?: number | null;
  steals?: number | null;
  blocks?: number | null;
  turnovers?: number | null;
  personalFouls?: number | null;
  offensiveRebounds?: number | null;
  defensiveRebounds?: number | null;
  threePointersMade?: number | null;
  threePointersAttempted?: number | null;
  twoPointersMade?: number | null;
  twoPointersAttempted?: number | null;
  freeThrowsMade?: number | null;
  freeThrowsAttempted?: number | null;
}

export interface SaveBasketballStatsData {
  userId: number;
  assists?: number | null;
  steals?: number | null;
  blocks?: number | null;
  turnovers?: number | null;
  personalFouls?: number | null;
  offensiveRebounds?: number | null;
  defensiveRebounds?: number | null;
  threePointersMade?: number | null;
  threePointersAttempted?: number | null;
  twoPointersMade?: number | null;
  twoPointersAttempted?: number | null;
  freeThrowsMade?: number | null;
  freeThrowsAttempted?: number | null;
}
