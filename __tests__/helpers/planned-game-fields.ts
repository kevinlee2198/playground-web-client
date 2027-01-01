import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { belongsToNothing, mockAnswers } from "../../tests/fixtures/mock-data/games";

export const plannedGameFields = {
  revision: 0,
  shareToken: null,
  cancelNote: null,
  result: null,
  winnerSide: null,
  localStart: "2026-03-10T15:00",
  startDay: null,
  startedAt: null,
  timeZone: "America/New_York",
  recording: null,
  kind: null,
  ...belongsToNothing,
  places: null,
  viewerAthlete: null,
  answers: mockAnswers(),
} satisfies Partial<GameDetailFragment>;
