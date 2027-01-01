import type { GameCardFragment } from "@/features/game/game-card.generated";
import type { GameListFragment } from "@/features/game/game-list.generated";
import {
  belongsToNothing,
  mockEnd,
  mockLoggedGame,
  participationTypeOf,
  startInNewYork,
} from "./games";

export const nobodyAnswered = {
  kind: null,
  ...belongsToNothing,
  places: null,
  viewerAthlete: null,
  answers: { count: { in: 0 }, waitingCount: 0 },
} satisfies Partial<GameCardFragment>;

export function mockGameCard(overrides: Partial<GameCardFragment> = {}): GameCardFragment {
  const {
    startDate = new Date().toISOString(),
    metadata = {
      __typename: "BasketballGameMetadata",
      basketballFormat: "FIVE_ON_FIVE",
      periods: null,
    },
    gameStatus = "SCHEDULED",
    sides = [],
  } = overrides;
  return {
    id: "game-1",
    revision: 0,
    ...startInNewYork(startDate),
    startDay: null,
    startedAt: null,
    sportType: "BASKETBALL",
    metadata,
    participationType: participationTypeOf(metadata),
    gameStatus,
    ...mockEnd({ gameStatus, sides }),
    visibility: "PUBLIC",
    shareToken: null,
    ...nobodyAnswered,
    viewerFollowingUsers: { nodes: [] },
    place: { name: null, address: { city: "Test City", state: "TS" } },
    court: null,
    sides,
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
  const { id, sportType, metadata, gameStatus, sides } = mockLoggedGame();
  const game = mockGameCard({
    id,
    startDay: day,
    startDate: `${day}T06:00:00Z`,
    sportType,
    metadata,
    gameStatus,
    sides,
  });
  return { day, cardDate, game };
}
