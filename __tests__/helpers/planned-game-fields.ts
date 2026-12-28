import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";

export const plannedGameFields = {
  revision: 0,
  localStart: "2026-03-10T15:00",
  startDay: null,
  startedAt: null,
  timeZone: "America/New_York",
  recording: null,
} satisfies Partial<GameDetailFragment>;
