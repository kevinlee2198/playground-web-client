import { buildConnection, emptyConnection } from "./connection";

const GAME_VIEWER_CAN_FLAGS = [
  "update",
  "delete",
  "start",
  "end",
  "cancel",
  "finalizeResults",
  "unfinalizeResults",
  "manageEditors",
  "invite",
  "enterStats",
  "enterOwnStats",
  "join",
  "leave",
  "addParticipants",
  "addMedia",
  "moderateMedia",
  "reportResult",
  "confirmResult",
  "disputeResult",
  "voidResult",
  "reschedule",
  "forfeit",
] as const;

export function mockGameViewerCan(overrides?: Record<string, boolean>) {
  return {
    ...Object.fromEntries(GAME_VIEWER_CAN_FLAGS.map((flag) => [flag, false])),
    ...overrides,
  };
}

export function mockGame(overrides?: Record<string, unknown>) {
  return {
    id: "game-1",
    startDate: new Date().toISOString(),
    endDate: null,
    origin: "PLANNED",
    startDay: null,
    recording: null,
    scoreRecorded: true,
    shareToken: null,
    sportType: "BASKETBALL",
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: "FIVE_ON_FIVE",
      periods: null,
    },
    gameStatus: "SCHEDULED",
    description: "A test game",
    viewerGameRole: "OWNER",
    visibility: "PUBLIC",
    statEntryMode: "OPEN",
    viewerInvitation: null,
    viewerCan: mockGameViewerCan({
      update: true,
      delete: true,
      start: true,
      cancel: true,
      manageEditors: true,
      invite: true,
      enterStats: true,
      addParticipants: true,
      moderateMedia: true,
    }),
    location: {
      name: "Test Court",
      address: { city: "Test City", state: "TS", country: "US" },
    },
    participants: emptyConnection(),
    media: emptyConnection(),
    ...overrides,
  };
}

export function calendarDayDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function mockLoggedGame(overrides?: Record<string, unknown>) {
  return mockGame({
    id: "game-logged-1",
    sportType: "TENNIS",
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
    gameStatus: "COMPLETE",
    origin: "LOGGED",
    startDate: "2026-11-22T06:00:00Z",
    startDay: "2026-11-22",
    recording: {
      recordedAt: "2026-11-23T02:00:00Z",
      recordedBy: {
        __typename: "User",
        id: "user-dev",
        username: "dev",
        displayName: "Dev",
        profilePicture: null,
      },
    },
    scoreRecorded: false,
    shareToken: "AbCdEfGhIjKlMnOpQrStUv",
    visibility: "PUBLIC",
    description: null,
    participants: buildConnection([
      mockParticipant({
        __typename: "IndividualParticipant",
        id: "participant-alice",
        participant: {
          __typename: "User",
          id: "user-alice",
          displayName: "Alice Example",
          username: "alice",
          profilePicture: null,
        },
        metadata: null,
      }),
      mockParticipant({
        __typename: "IndividualParticipant",
        id: "participant-bob",
        participant: {
          __typename: "User",
          id: "user-bob",
          displayName: "Bob Example",
          username: "bob",
          profilePicture: null,
        },
        metadata: null,
      }),
    ]),
    ...overrides,
  });
}

export function mockRecentDateOnlyGame() {
  const day = calendarDayDaysAgo(1);
  const cardDate = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
  const game = mockLoggedGame({ startDay: day, startDate: `${day}T06:00:00Z` });
  return { day, cardDate, game };
}

export function mockGamesListResponse(games?: Record<string, unknown>[]) {
  return {
    data: {
      games: buildConnection(games ?? [mockGame()]),
    },
  };
}

export function mockEmptyGamesResponse() {
  return { data: { games: emptyConnection() } };
}

export function mockGameDetailResponse(overrides?: Record<string, unknown>) {
  return { data: { game: mockGame(overrides) } };
}

export function mockGameNotFoundResponse() {
  return { data: { game: null } };
}

export function mockBasketballStatsResponse() {
  return { data: { basketballStats: [] } };
}

export function mockParticipant(overrides?: Record<string, unknown>) {
  return {
    __typename: "TeamInstance",
    id: "participant-1",
    name: "Team A",
    metadata: null,
    roster: [],
    guests: [],
    ...overrides,
  };
}
