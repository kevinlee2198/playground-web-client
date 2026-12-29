import type { GamePageQuery } from "@/features/game-page/game-page.generated";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import type {
  GameParticipant_IndividualParticipant_Fragment,
  GameUser_User_Fragment,
  SideScore_PointsScore_Fragment,
  SideScore_SetsScore_Fragment,
  SideScore_TennisScore_Fragment,
} from "@/graphql/game.generated";
import { localDateTimeIn } from "@/lib/game-date";
import { TEST_BACKEND_USER_ID } from "../test-ids";
import { buildConnection, emptyConnection } from "./connection";

export type MockGame = Omit<NonNullable<GamePageQuery["game"]>, "stats">;

type MockAnswers = Pick<MockGame, Extract<keyof MockGame, `can${string}`>>;

export type MockTeam = Extract<
  MockGame["participants"]["edges"][number]["node"],
  { __typename: "TeamInstance" }
>;

export const nothingAllowed = {
  canUpdate: false,
  canDelete: false,
  canStart: false,
  canEnd: false,
  canFinalizeResults: false,
  canUnfinalizeResults: false,
  canManageEditors: false,
  canInvite: false,
  canAddParticipants: false,
  canAddTeam: false,
  canEnterStats: false,
  canEnterOwnStats: false,
  canAddMedia: false,
  canModerateMedia: false,
  canJoin: false,
  canLeave: false,
} satisfies MockAnswers;

function ownerCan({
  gameStatus,
  recording,
  metadata,
  participants,
}: Pick<MockGame, "gameStatus" | "recording" | "metadata" | "participants">): MockAnswers {
  const isPlanned = recording === null;
  const isOff = gameStatus === "CANCELLED" || gameStatus === "FORFEITED";
  const isScheduled = gameStatus === "SCHEDULED";
  const isInProgress = gameStatus === "IN_PROGRESS";
  const isComplete = gameStatus === "COMPLETE";
  const isFinalized = gameStatus === "FINALIZED";
  const hasStarted = isInProgress || isComplete || isFinalized;
  const isSingles = (Object.values(metadata) as unknown[]).includes("SINGLES");
  const isFull = participants.edges.length >= 2;
  const viewerPlays = participants.edges
    .flatMap(({ node }) => (node.__typename === "TeamInstance" ? node.roster : [node.participant]))
    .some((player) => player?.__typename === "User" && player.id === TEST_BACKEND_USER_ID);
  return {
    ...nothingAllowed,
    canUpdate: !isOff,
    canDelete: true,
    canStart: isScheduled,
    canEnd: isInProgress,
    canFinalizeResults: isComplete && isPlanned,
    canUnfinalizeResults: isFinalized,
    canManageEditors: true,
    canInvite: isScheduled || isInProgress,
    canAddParticipants: !isOff,
    canAddTeam: !isSingles && !isFull && !isOff,
    canEnterStats: hasStarted,
    canAddMedia: hasStarted,
    canModerateMedia: true,
    canJoin: isSingles && !isFull && !viewerPlays && isPlanned && !isOff && !isFinalized,
    canLeave: viewerPlays,
  };
}

export const tennisDoubles = {
  sportType: "TENNIS",
  metadata: {
    __typename: "TennisGameMetadata",
    tennisFormat: "DOUBLES",
    tennisBestOf: 3,
    tiebreakFinalSet: true,
  },
} satisfies Partial<MockGame>;

export function startInNewYork(startDate: string) {
  const timeZone = "America/New_York";
  return { startDate, localStart: localDateTimeIn(new Date(startDate), timeZone), timeZone };
}

export function mockGame(overrides: Partial<MockGame> = {}): MockGame {
  const { startDate = new Date().toISOString() } = overrides;
  const game: Omit<MockGame, keyof MockAnswers> = {
    id: "game-1",
    revision: 0,
    ...startInNewYork(startDate),
    startDay: null,
    startedAt: null,
    recording: null,
    sportType: "BASKETBALL",
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: "FIVE_ON_FIVE",
      periods: null,
    },
    gameStatus: "SCHEDULED",
    description: "A test game",
    visibility: "PUBLIC",
    statEntryMode: "OPEN",
    viewerInvitation: null,
    place: {
      name: "Test Court",
      address: {
        street: null,
        city: "Test City",
        state: "TS",
        postalCode: null,
        country: "US",
      },
      coordinates: null,
      venue: null,
    },
    court: null,
    participants: emptyConnection(),
    media: emptyConnection(),
    ...overrides,
  };
  return { ...ownerCan(game), ...game };
}

export function eventGameOf(game: MockGame): GameDetailFragment {
  const { media: _media, ...eventGame } = game;
  return eventGame;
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
    startDate: "2026-11-22T06:00:00Z",
    startDay: "2026-11-22",
    recording: {
      recordedBy: {
        id: "user-dev",
        username: "dev",
        displayName: "Dev",
        profilePicture: null,
      },
    },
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

export function mockUserRef(id: string, displayName: string): GameUser_User_Fragment {
  return {
    __typename: "User",
    id,
    displayName,
    username: displayName.split(" ")[0].toLowerCase(),
    profilePicture: null,
  };
}

export function pointsScore(points: number): SideScore_PointsScore_Fragment {
  return { __typename: "PointsScore", points };
}

export function setsScore(setsWon: number, points: number[]): SideScore_SetsScore_Fragment {
  return { __typename: "SetsScore", setsWon, sets: points.map((won) => ({ points: won })) };
}

export function tennisScore(
  setsWon: number,
  sets: (number | [games: number, tiebreakPoints: number])[],
): SideScore_TennisScore_Fragment {
  return {
    __typename: "TennisScore",
    setsWon,
    sets: sets.map((set) => {
      const [games, tiebreakPoints = null] = [set].flat();
      return { games, tiebreakPoints };
    }),
  };
}

export function mockTeam(overrides?: Partial<MockTeam>): MockTeam {
  return {
    __typename: "TeamInstance",
    id: "participant-1",
    name: "Team A",
    score: null,
    roster: [],
    guests: [],
    canJoin: false,
    ...overrides,
  };
}

export function mockIndividual(
  overrides?: Partial<GameParticipant_IndividualParticipant_Fragment>,
): GameParticipant_IndividualParticipant_Fragment {
  return {
    __typename: "IndividualParticipant",
    id: "participant-1",
    participant: null,
    score: null,
    ...overrides,
  };
}
