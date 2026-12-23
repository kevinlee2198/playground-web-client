import { GameOrigin } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";

export const plannedGameFields = {
  revision: 0,
  origin: GameOrigin.PLANNED,
  startDay: null,
  recording: null,
  scoreRecorded: true,
  shareToken: null,
} satisfies Pick<GameDetailFragment, "revision" | "origin" | "startDay" | "recording" | "scoreRecorded" | "shareToken">;
