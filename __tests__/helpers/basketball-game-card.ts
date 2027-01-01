import type { GameCardFragment } from "@/features/game/game-card.generated";
import type { GameListFragment } from "@/features/game/game-list.generated";
import {
  GameStatus,
  GameVisibility,
  ParticipationType,
  SportType,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import { mockEnd, pointsScore } from "../../tests/fixtures/mock-data/games";
import { nobodyAnswered } from "../../tests/fixtures/mock-data/game-cards";
import { teamSides } from "./team-sides";

export function basketballGameCard(overrides: Partial<GameCardFragment> = {}): GameCardFragment {
  const { gameStatus = GameStatus.COMPLETE, sides = teamSides(pointsScore(45), pointsScore(38)) } =
    overrides;
  return {
    id: "1",
    revision: 0,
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
    gameStatus,
    ...mockEnd({ gameStatus, sides }),
    visibility: GameVisibility.PUBLIC,
    shareToken: null,
    ...nobodyAnswered,
    viewerFollowingUsers: { nodes: [] },
    place: { name: null, address: { city: "Los Angeles", state: "CA" } },
    court: null,
    participationType: ParticipationType.TEAM,
    sides,
    ...overrides,
  };
}

export function basketballGameList(): GameListFragment {
  return {
    edges: [{ distance: null, node: basketballGameCard() }],
    pageInfo: { hasNextPage: false, endCursor: null },
  };
}
