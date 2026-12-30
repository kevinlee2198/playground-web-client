import type { GameDetailFragment } from "@/features/game/game-detail.generated";

export const plannedGameFields = {
  revision: 0,
  localStart: "2026-03-10T15:00",
  startDay: null,
  startedAt: null,
  timeZone: "America/New_York",
  recording: null,
  kind: null,
  group: null,
} satisfies Partial<GameDetailFragment>;
