import {
  GameRole,
  GameStatus,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { gameViewerCan } from "./game-viewer-can";
import { plannedGameFields } from "./planned-game-fields";

export function basketballGameDetail(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    description: null,
    startDate: "2026-03-10T19:00:00Z",
    endDate: "2026-03-10T21:00:00Z",
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: 4,
    },
    gameStatus: GameStatus.IN_PROGRESS,
    viewerGameRole: GameRole.OWNER,
    viewerCan: gameViewerCan(),
    visibility: GameVisibility.PUBLIC,
    viewerInvitation: null,
    statEntryMode: StatEntryMode.OPEN,
    location: null,
    participants: {
      edges: [
        {
          node: {
            __typename: "TeamInstance",
            id: "10",
            name: "Team Alpha",
            roster: [],
            guests: [],
            metadata: {
              __typename: "BasketballParticipantMetadata",
              score: 45,
            },
          },
        },
        {
          node: {
            __typename: "TeamInstance",
            id: "11",
            name: "Team Beta",
            roster: [],
            guests: [],
            metadata: {
              __typename: "BasketballParticipantMetadata",
              score: 38,
            },
          },
        },
      ],
    },
    ...plannedGameFields,
    ...overrides,
  };
}
