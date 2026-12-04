import type { StatsNode, SaveStatsInput } from "./base";

export interface VolleyballStatsNode extends StatsNode {
  kills: number | null;
  attackErrors: number | null;
  attackAttempts: number | null;
  aces: number | null;
  serviceErrors: number | null;
  blocks: number | null;
  blockErrors: number | null;
  digs: number | null;
  receptionErrors: number | null;
  assists: number | null;
  points: number | null;
}

export interface SaveVolleyballStatsInput extends SaveStatsInput {
  kills?: number | null;
  attackErrors?: number | null;
  attackAttempts?: number | null;
  aces?: number | null;
  serviceErrors?: number | null;
  blocks?: number | null;
  blockErrors?: number | null;
  digs?: number | null;
  receptionErrors?: number | null;
  assists?: number | null;
}

export interface SaveVolleyballStatsData {
  userId: number;
  kills?: number | null;
  attackErrors?: number | null;
  attackAttempts?: number | null;
  aces?: number | null;
  serviceErrors?: number | null;
  blocks?: number | null;
  blockErrors?: number | null;
  digs?: number | null;
  receptionErrors?: number | null;
  assists?: number | null;
}
