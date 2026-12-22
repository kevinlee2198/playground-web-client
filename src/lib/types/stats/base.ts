import type { GameUser, UserRef } from "@/lib/types/game";

export interface GameRef {
  id: string;
}

export interface StatsNode<U extends GameUser = UserRef> {
  id: string;
  user: U;
  game?: GameRef;
}

export interface SaveStatsInput {
  userId: string;
  gameId: string;
}
