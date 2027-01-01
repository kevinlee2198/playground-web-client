import type { GameHomeFragment } from "@/features/game/game-audience.generated";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { GameBelongsTo, GameVisibility } from "@/graphql/enums.generated";

const { PUBLIC, PROTECTED, LINK, PRIVATE } = GameVisibility;

export function homeIn(group: GroupToAddToFragment | null): GameHomeFragment {
  return {
    belongsTo: group ? GameBelongsTo.GROUP : GameBelongsTo.NOTHING,
    group,
    league: null,
  };
}

export function audienceChoices(belongsTo: GameBelongsTo, isRecorded: boolean): GameVisibility[] {
  switch (belongsTo) {
    case GameBelongsTo.SEASON:
      return [PUBLIC, PRIVATE];
    case GameBelongsTo.GROUP:
      return isRecorded ? [PRIVATE, LINK] : [PRIVATE, LINK, PUBLIC];
    case GameBelongsTo.NOTHING:
      return isRecorded ? [LINK, PRIVATE] : [PUBLIC, PROTECTED, LINK, PRIVATE];
  }
}

interface NewGameAudience {
  group: GroupToAddToFragment | null;
  groups: GroupToAddToFragment[] | null;
  visibility: GameVisibility | undefined;
  isRecorded: boolean;
}

export function newGameAudience({
  group: chosen,
  groups,
  visibility: picked,
  isRecorded,
}: NewGameAudience) {
  const group = groups?.find(({ id }) => id === chosen?.id) ?? chosen;
  const home = homeIn(group);
  const choices =
    group && !group.canUpdate ? [PRIVATE] : audienceChoices(home.belongsTo, isRecorded);
  return { home, choices, visibility: picked && choices.includes(picked) ? picked : choices[0] };
}
