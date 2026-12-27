import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";

export const plannedGameFields = {
  revision: 0,
  localStart: "2026-03-10T15:00",
  startDay: null,
  recording: null,
} satisfies Pick<GameDetailFragment, "revision" | "localStart" | "startDay" | "recording">;
