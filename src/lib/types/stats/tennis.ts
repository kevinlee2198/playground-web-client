import type { GameUser, UserRef } from "@/lib/types/game";
import type { StatsNode, SaveStatsInput } from "./base";

export interface TennisStatsNode<U extends GameUser = UserRef>
  extends StatsNode<U> {
  aces: number | null;
  doubleFaults: number | null;
  firstServesIn: number | null;
  firstServeAttempts: number | null;
  firstServePointsWon: number | null;
  firstServePointsPlayed: number | null;
  secondServePointsWon: number | null;
  secondServePointsPlayed: number | null;
  breakPointsConverted: number | null;
  breakPointsFaced: number | null;
  returnPointsWon: number | null;
  returnPointsPlayed: number | null;
  winners: number | null;
  unforcedErrors: number | null;
  totalPointsWon: number | null;
}

export interface SaveTennisStatsInput extends SaveStatsInput {
  aces?: number | null;
  doubleFaults?: number | null;
  firstServesIn?: number | null;
  firstServeAttempts?: number | null;
  firstServePointsWon?: number | null;
  firstServePointsPlayed?: number | null;
  secondServePointsWon?: number | null;
  secondServePointsPlayed?: number | null;
  breakPointsConverted?: number | null;
  breakPointsFaced?: number | null;
  returnPointsWon?: number | null;
  returnPointsPlayed?: number | null;
  winners?: number | null;
  unforcedErrors?: number | null;
  totalPointsWon?: number | null;
}

export interface SaveTennisStatsData {
  userId: number;
  aces?: number | null;
  doubleFaults?: number | null;
  firstServesIn?: number | null;
  firstServeAttempts?: number | null;
  firstServePointsWon?: number | null;
  firstServePointsPlayed?: number | null;
  secondServePointsWon?: number | null;
  secondServePointsPlayed?: number | null;
  breakPointsConverted?: number | null;
  breakPointsFaced?: number | null;
  returnPointsWon?: number | null;
  returnPointsPlayed?: number | null;
  winners?: number | null;
  unforcedErrors?: number | null;
  totalPointsWon?: number | null;
}
