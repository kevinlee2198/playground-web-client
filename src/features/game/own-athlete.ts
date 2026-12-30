import type { GameSideFragment } from "@/features/game/game-detail.generated";

export function ownAthlete(
  sides: readonly Pick<GameSideFragment, "athletes">[],
  currentUserId: string | null,
): GameSideFragment["athletes"][number] | undefined {
  return sides
    .flatMap(({ athletes }) => athletes)
    .find(({ person }) => person.user?.id === currentUserId);
}
