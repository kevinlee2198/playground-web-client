import { GameOrigin } from "@/graphql/enums.generated";
import type { GameDetail } from "@/lib/types/game";

export const plannedGameFields = {
  origin: GameOrigin.PLANNED,
  startDay: null,
  recording: null,
  scoreRecorded: true,
  shareToken: null,
} satisfies Pick<GameDetail, "origin" | "startDay" | "recording" | "scoreRecorded" | "shareToken">;
