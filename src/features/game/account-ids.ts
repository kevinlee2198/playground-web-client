import type { GameSideFragment } from "@/features/game/game-detail.generated";

export function accountIds(sides: Pick<GameSideFragment, "athletes">[]): Set<string> {
  return new Set(
    sides.flatMap(({ athletes }) => athletes.flatMap(({ person }) => person.user?.id ?? [])),
  );
}
