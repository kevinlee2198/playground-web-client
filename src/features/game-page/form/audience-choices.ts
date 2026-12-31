import { GameBelongsTo, GameVisibility } from "@/graphql/enums.generated";

const { PUBLIC, PROTECTED, LINK, PRIVATE } = GameVisibility;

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
