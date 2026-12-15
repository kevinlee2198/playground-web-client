import type { GameUser, UserRef } from "@/lib/types/game";
import type { StatsNode, SaveStatsInput } from "./base";

export interface PickleballStatsNode<U extends GameUser = UserRef>
  extends StatsNode<U> {
  aces: number | null;
  faults: number | null;
  doubleFaults: number | null;
  pointsWon: number | null;
  winners: number | null;
  unforcedErrors: number | null;
  forcedErrors: number | null;
  dinks: number | null;
  drives: number | null;
  drops: number | null;
  lobs: number | null;
  volleys: number | null;
  overheads: number | null;
}

export interface SavePickleballStatsInput extends SaveStatsInput {
  aces?: number | null;
  faults?: number | null;
  doubleFaults?: number | null;
  pointsWon?: number | null;
  winners?: number | null;
  unforcedErrors?: number | null;
  forcedErrors?: number | null;
  dinks?: number | null;
  drives?: number | null;
  drops?: number | null;
  lobs?: number | null;
  volleys?: number | null;
  overheads?: number | null;
}

export interface SavePickleballStatsData {
  userId: number;
  aces?: number | null;
  faults?: number | null;
  doubleFaults?: number | null;
  pointsWon?: number | null;
  winners?: number | null;
  unforcedErrors?: number | null;
  forcedErrors?: number | null;
  dinks?: number | null;
  drives?: number | null;
  drops?: number | null;
  lobs?: number | null;
  volleys?: number | null;
  overheads?: number | null;
}
