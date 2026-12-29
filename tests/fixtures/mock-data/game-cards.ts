import type { GameCardFragment } from "@/features/game/game-card.generated";
import type { GameListFragment } from "@/features/game/game-list.generated";
import { buildConnection } from "./connection";
import { mockIndividual, mockUserRef, startInNewYork } from "./games";

export function mockGameCard(overrides: Partial<GameCardFragment> = {}): GameCardFragment {
  const { startDate = new Date().toISOString() } = overrides;
  return {
    id: "game-1",
    ...startInNewYork(startDate),
    startDay: null,
    startedAt: null,
    sportType: "BASKETBALL",
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: "FIVE_ON_FIVE",
      periods: null,
    },
    gameStatus: "SCHEDULED",
    visibility: "PUBLIC",
    viewerInvitation: null,
    viewerFollowingUsers: { nodes: [] },
    place: { name: null, address: { city: "Test City", state: "TS" } },
    participants: { edges: [] },
    ...overrides,
  };
}

export function mockGameList(games: GameCardFragment[] = [mockGameCard()]): GameListFragment {
  return {
    edges: games.map((node) => ({ distance: null, node })),
    pageInfo: { hasNextPage: false, endCursor: null },
  };
}

export function mockRecentDateOnlyGame() {
  const day = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const cardDate = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
  const game = mockGameCard({
    id: "game-logged-1",
    startDay: day,
    startDate: `${day}T06:00:00Z`,
    sportType: "TENNIS",
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
    gameStatus: "COMPLETE",
    participants: buildConnection([
      mockIndividual({
        id: "participant-alice",
        participant: mockUserRef("user-alice", "Alice Example"),
      }),
      mockIndividual({
        id: "participant-bob",
        participant: mockUserRef("user-bob", "Bob Example"),
      }),
    ]),
  });
  return { day, cardDate, game };
}
