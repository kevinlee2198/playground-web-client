import type { SaveStatsInput } from "./base";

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
  userId: string;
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
