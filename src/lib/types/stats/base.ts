import type { GameUser, UserRef } from "@/lib/types/game";

export interface GameRef {
  id: number;
}

export interface StatsNode<U extends GameUser = UserRef> {
  id: number;
  user: U;
  game?: GameRef;
}

export interface SaveStatsInput {
  userId: number;
  gameId: number;
}
