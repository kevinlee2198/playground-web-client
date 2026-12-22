import type { GameCardFragment } from "@/components/game/game-card.generated";
import type { GameListFragment } from "@/graphql/game-list.generated";
import {
  GameStatus,
  GameVisibility,
  SportType,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";

export function basketballGameCard(overrides: Partial<GameCardFragment> = {}): GameCardFragment {
  return {
    id: "1",
    startDate: "2026-03-10T19:00:00Z",
    startDay: null,
    scoreRecorded: true,
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: 4,
    },
    gameStatus: GameStatus.COMPLETE,
    visibility: GameVisibility.PUBLIC,
    viewerInvitation: null,
    viewerFollowingUsers: { nodes: [] },
    location: {
      address: { city: "Los Angeles", state: "CA", country: "US" },
    },
    participants: {
      edges: [
        {
          node: {
            __typename: "TeamInstance",
            id: "1",
            name: "Team Alpha",
            roster: [], guests: [],
            metadata: { __typename: "BasketballParticipantMetadata", score: 45 },
          },
        },
        {
          node: {
            __typename: "TeamInstance",
            id: "2",
            name: "Team Beta",
            roster: [], guests: [],
            metadata: { __typename: "BasketballParticipantMetadata", score: 38 },
          },
        },
      ],
    },
    ...overrides,
  };
}

export function basketballGameList(): GameListFragment {
  return {
    edges: [{ distance: null, node: basketballGameCard() }],
    pageInfo: { hasNextPage: false, endCursor: null },
  };
}
