import type { GameUserFragment } from "@/graphql/game.generated";
import type { UserRef } from "@/lib/types/game";

export interface StatsNode<U extends GameUserFragment = UserRef> {
  id: string;
  user: U;
}

export type UserStatsRow<T extends StatsNode<GameUserFragment>> = T & { user: UserRef };

export interface SaveStatsInput {
  userId: string;
  gameId: string;
}
