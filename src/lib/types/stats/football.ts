import type { GameUser, UserRef } from "@/lib/types/game";
import type { StatsNode, SaveStatsInput } from "./base";

export interface FootballOffensiveStatsNode<U extends GameUser = UserRef>
  extends StatsNode<U> {
  completions: number | null;
  passAttempts: number | null;
  passingYards: number | null;
  passingTouchdowns: number | null;
  interceptionsThrown: number | null;
  sacksTaken: number | null;
  sackYardsLost: number | null;
  rushAttempts: number | null;
  rushingYards: number | null;
  rushingTouchdowns: number | null;
  fumbles: number | null;
  fumblesLost: number | null;
  receptions: number | null;
  targets: number | null;
  receivingYards: number | null;
  receivingTouchdowns: number | null;
}

export interface SaveFootballOffensiveStatsInput extends SaveStatsInput {
  completions?: number | null;
  passAttempts?: number | null;
  passingYards?: number | null;
  passingTouchdowns?: number | null;
  interceptionsThrown?: number | null;
  sacksTaken?: number | null;
  sackYardsLost?: number | null;
  rushAttempts?: number | null;
  rushingYards?: number | null;
  rushingTouchdowns?: number | null;
  fumbles?: number | null;
  fumblesLost?: number | null;
  receptions?: number | null;
  targets?: number | null;
  receivingYards?: number | null;
  receivingTouchdowns?: number | null;
}

export interface SaveFootballOffensiveStatsData {
  userId: string;
  completions?: number | null;
  passAttempts?: number | null;
  passingYards?: number | null;
  passingTouchdowns?: number | null;
  interceptionsThrown?: number | null;
  sacksTaken?: number | null;
  sackYardsLost?: number | null;
  rushAttempts?: number | null;
  rushingYards?: number | null;
  rushingTouchdowns?: number | null;
  fumbles?: number | null;
  fumblesLost?: number | null;
  receptions?: number | null;
  targets?: number | null;
  receivingYards?: number | null;
  receivingTouchdowns?: number | null;
}

export interface FootballDefensiveStatsNode<U extends GameUser = UserRef>
  extends StatsNode<U> {
  soloTackles: number | null;
  assistedTackles: number | null;
  sacks: number | null;
  tacklesForLoss: number | null;
  passesDefended: number | null;
  interceptions: number | null;
  interceptionReturnYards: number | null;
  interceptionReturnTouchdowns: number | null;
  forcedFumbles: number | null;
  fumbleRecoveries: number | null;
  fumbleReturnYards: number | null;
  fumbleReturnTouchdowns: number | null;
  safeties: number | null;
}

export interface SaveFootballDefensiveStatsInput extends SaveStatsInput {
  soloTackles?: number | null;
  assistedTackles?: number | null;
  sacks?: number | null;
  tacklesForLoss?: number | null;
  passesDefended?: number | null;
  interceptions?: number | null;
  interceptionReturnYards?: number | null;
  interceptionReturnTouchdowns?: number | null;
  forcedFumbles?: number | null;
  fumbleRecoveries?: number | null;
  fumbleReturnYards?: number | null;
  fumbleReturnTouchdowns?: number | null;
  safeties?: number | null;
}

export interface SaveFootballDefensiveStatsData {
  userId: string;
  soloTackles?: number | null;
  assistedTackles?: number | null;
  sacks?: number | null;
  tacklesForLoss?: number | null;
  passesDefended?: number | null;
  interceptions?: number | null;
  interceptionReturnYards?: number | null;
  interceptionReturnTouchdowns?: number | null;
  forcedFumbles?: number | null;
  fumbleRecoveries?: number | null;
  fumbleReturnYards?: number | null;
  fumbleReturnTouchdowns?: number | null;
  safeties?: number | null;
}

export interface FootballSpecialTeamsStatsNode<U extends GameUser = UserRef>
  extends StatsNode<U> {
  fieldGoalsMade: number | null;
  fieldGoalsAttempted: number | null;
  longestFieldGoal: number | null;
  extraPointsMade: number | null;
  extraPointsAttempted: number | null;
  punts: number | null;
  puntYards: number | null;
  longestPunt: number | null;
  puntReturns: number | null;
  puntReturnYards: number | null;
  puntReturnTouchdowns: number | null;
  kickReturns: number | null;
  kickReturnYards: number | null;
  kickReturnTouchdowns: number | null;
}

export interface SaveFootballSpecialTeamsStatsInput extends SaveStatsInput {
  fieldGoalsMade?: number | null;
  fieldGoalsAttempted?: number | null;
  longestFieldGoal?: number | null;
  extraPointsMade?: number | null;
  extraPointsAttempted?: number | null;
  punts?: number | null;
  puntYards?: number | null;
  longestPunt?: number | null;
  puntReturns?: number | null;
  puntReturnYards?: number | null;
  puntReturnTouchdowns?: number | null;
  kickReturns?: number | null;
  kickReturnYards?: number | null;
  kickReturnTouchdowns?: number | null;
}

export interface SaveFootballSpecialTeamsStatsData {
  userId: string;
  fieldGoalsMade?: number | null;
  fieldGoalsAttempted?: number | null;
  longestFieldGoal?: number | null;
  extraPointsMade?: number | null;
  extraPointsAttempted?: number | null;
  punts?: number | null;
  puntYards?: number | null;
  longestPunt?: number | null;
  puntReturns?: number | null;
  puntReturnYards?: number | null;
  puntReturnTouchdowns?: number | null;
  kickReturns?: number | null;
  kickReturnYards?: number | null;
  kickReturnTouchdowns?: number | null;
}
