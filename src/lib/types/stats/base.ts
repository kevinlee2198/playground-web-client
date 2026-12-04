import type { UserRef } from "@/lib/types/game";

export interface GameRef {
  id: number;
}

export interface StatsNode {
  id: number;
  user: UserRef;
  game?: GameRef;
}

export interface SaveStatsInput {
  userId: number;
  gameId: number;
}
