import type { GameSideFragment } from "@/features/game/game-detail.generated";

export function ownAthleteId(
  sides: readonly Pick<GameSideFragment, "athletes">[],
  currentUserId: string | null,
): string | null {
  const own = sides
    .flatMap(({ athletes }) => athletes)
    .find(({ person }) => person.user?.id === currentUserId);
  return own?.id ?? null;
}
