import type { GameUserFragment } from "@/graphql/game.generated";
import { isUserRef, type UserRef } from "@/lib/types/game";

export interface StatsNode {
  id: string;
  user: GameUserFragment;
}

export type UserStatsRow<T extends StatsNode> = T & { user: UserRef };

export function isUserStatsRow<T extends StatsNode>(
  row: T,
): row is UserStatsRow<T> {
  return isUserRef(row.user);
}
