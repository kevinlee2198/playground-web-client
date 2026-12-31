import { expect, it } from "vitest";
import { audienceChoices } from "@/features/game-page/form/audience-choices";
import { GameBelongsTo, GameVisibility } from "@/graphql/enums.generated";

const { NOTHING, GROUP, SEASON } = GameBelongsTo;
const { PUBLIC, PROTECTED, LINK, PRIVATE } = GameVisibility;

it.each([
  ["a planned game of nobody", NOTHING, false, [PUBLIC, PROTECTED, LINK, PRIVATE]],
  ["a game of nobody added after it was played", NOTHING, true, [LINK, PRIVATE]],
  ["a group's planned game", GROUP, false, [PRIVATE, LINK, PUBLIC]],
  ["a group's game added after it was played", GROUP, true, [PRIVATE, LINK]],
  ["a league's game", SEASON, false, [PUBLIC, PRIVATE]],
])("offers %s exactly its choices, the one at the start first", (_what, belongsTo, isRecorded, choices) => {
  expect(audienceChoices(belongsTo, isRecorded)).toEqual(choices);
});
