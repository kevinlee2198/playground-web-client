import type { GamePageQuery } from "@/app/[locale]/game/[id]/game-page.generated";
import type {
  GameParticipant_IndividualParticipant_Fragment,
  GameParticipant_TeamInstance_Fragment,
  GameParticipantFragment,
  GameUser_User_Fragment,
} from "@/graphql/game.generated";
import { buildConnection, emptyConnection } from "./connection";

export type MockGame = NonNullable<GamePageQuery["game"]>;

export function mockGameViewerCan(
  overrides?: Partial<MockGame["viewerCan"]>,
): MockGame["viewerCan"] {
  return {
    update: false,
    delete: false,
    start: false,
    end: false,
    cancel: false,
    finalizeResults: false,
    unfinalizeResults: false,
    manageEditors: false,
    invite: false,
    enterStats: false,
    enterOwnStats: false,
    join: false,
    leave: false,
    addParticipants: false,
    addMedia: false,
    moderateMedia: false,
    reportResult: false,
    confirmResult: false,
    disputeResult: false,
    voidResult: false,
    reschedule: false,
    forfeit: false,
    ...overrides,
  };
}

function managerCan({
  viewerGameRole,
  gameStatus,
  origin,
  metadata,
  participants,
}: Omit<MockGame, "viewerCan">): MockGame["viewerCan"] {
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
  const isSingles = (Object.values(metadata) as unknown[]).includes("SINGLES");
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

export function mockGame({ viewerCan, ...overrides }: Partial<MockGame> = {}): MockGame {
  const game: Omit<MockGame, "viewerCan"> = {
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
      id: "location-1",
      name: "Test Court",
      address: {
        street: null,
        city: "Test City",
        state: "TS",
        postalCode: null,
        country: "US",
      },
      coordinates: null,
    },
    participants: emptyConnection(),
    media: emptyConnection(),
    ...overrides,
  };
  return { ...game, viewerCan: viewerCan ?? managerCan(game) };
}

export function calendarDayDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function mockLoggedGame(overrides?: Partial<MockGame>): MockGame {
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
      mockIndividual({
        id: "participant-alice",
        participant: mockUserRef("user-alice", "Alice Example"),
      }),
      mockIndividual({
        id: "participant-bob",
        participant: mockUserRef("user-bob", "Bob Example"),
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

export function mockGamesListResponse(games?: MockGame[]) {
  return {
    data: {
      games: buildConnection(games ?? [mockGame()]),
    },
  };
}

export function mockEmptyGamesResponse() {
  return { data: { games: emptyConnection() } };
}

export function mockUserRef(id: string, displayName: string): GameUser_User_Fragment {
  return {
    __typename: "User",
    id,
    displayName,
    username: displayName.split(" ")[0].toLowerCase(),
    profilePicture: null,
  };
}

export function mockTeam(
  overrides?: Partial<GameParticipant_TeamInstance_Fragment>,
): GameParticipantFragment {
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

export function mockIndividual(
  overrides?: Partial<GameParticipant_IndividualParticipant_Fragment>,
): GameParticipantFragment {
  return {
    __typename: "IndividualParticipant",
    id: "participant-1",
    participant: null,
    metadata: null,
    ...overrides,
  };
}
