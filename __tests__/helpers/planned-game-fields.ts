import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";

export const plannedGameFields = {
  revision: 0,
  startDay: null,
  recording: null,
  scoreRecorded: true,
  shareToken: null,
} satisfies Pick<GameDetailFragment, "revision" | "startDay" | "recording" | "scoreRecorded" | "shareToken">;
