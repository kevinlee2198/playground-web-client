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

function managerCan({
  viewerGameRole,
  gameStatus,
  origin,
  metadata,
  participants,
}: {
  viewerGameRole: string | null;
  gameStatus: string;
  origin: string;
  metadata: Record<string, unknown> | null;
  participants: { edges: unknown[] };
}) {
  if (viewerGameRole === null) {
    throw new Error(
      "mockGame: pass viewerCan for a viewer without a game role; the role alone does not decide it",
    );
  }
  const isOwner = viewerGameRole === "OWNER";
  const isPlanned = origin === "PLANNED";
  const isOff = gameStatus === "CANCELLED" || gameStatus === "FORFEITED";
  const isScheduled = gameStatus === "SCHEDULED";
  const isInProgress = gameStatus === "IN_PROGRESS";
  const isComplete = gameStatus === "COMPLETE";
  const isFinalized = gameStatus === "FINALIZED";
  const hasStarted = isInProgress || isComplete || isFinalized;
  const isSingles = Object.values(metadata ?? {}).includes("SINGLES");
  return mockGameViewerCan({
    update: !isOff,
    delete: isOwner && !isOff,
    start: isScheduled,
    end: isInProgress,
    cancel: isScheduled,
    finalizeResults: isComplete && isPlanned,
    unfinalizeResults: isFinalized,
    manageEditors: isOwner,
    invite: isScheduled || isInProgress,
    enterStats: hasStarted,
    join:
      isPlanned &&
      !isOff &&
      !isFinalized &&
      (isSingles || participants.edges.length > 0),
    addParticipants: !isOff,
    addMedia: hasStarted,
    moderateMedia: true,
  });
}

export function mockGame(overrides?: Record<string, unknown>) {
  const game = {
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
    location: {
      name: "Test Court",
      address: { city: "Test City", state: "TS", country: "US" },
    },
    participants: emptyConnection(),
    media: emptyConnection(),
    ...overrides,
  };
  return "viewerCan" in game ? game : { viewerCan: managerCan(game), ...game };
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
