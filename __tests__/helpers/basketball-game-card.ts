import type { GameCardFragment } from "@/features/game/game-card.generated";
import type { GameListFragment } from "@/features/game/game-list.generated";
import {
  GameStatus,
  GameVisibility,
  SportType,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import { pointsScore } from "../../tests/fixtures/mock-data/games";

export function basketballGameCard(overrides: Partial<GameCardFragment> = {}): GameCardFragment {
  return {
    id: "1",
    startDate: "2026-03-10T19:00:00Z",
    localStart: "2026-03-10T15:00",
    startDay: null,
    startedAt: null,
    timeZone: "America/New_York",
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
    place: { name: null, address: { city: "Los Angeles", state: "CA" } },
    participants: {
      edges: [
        {
          node: {
            __typename: "TeamInstance",
            id: "1",
            name: "Team Alpha",
            roster: [], guests: [],
            score: pointsScore(45),
          },
        },
        {
          node: {
            __typename: "TeamInstance",
            id: "2",
            name: "Team Beta",
            roster: [], guests: [],
            score: pointsScore(38),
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
