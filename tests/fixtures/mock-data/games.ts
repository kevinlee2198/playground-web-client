import type { PersonFragment } from "@/components/playground/person.generated";
import type { GamePageQuery } from "@/features/game-page/game-page.generated";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { totalOf } from "@/features/game/score/side-scores";
import type {
  SideScore_PointsScore_Fragment,
  SideScore_SetsScore_Fragment,
  SideScore_TennisScore_Fragment,
} from "@/graphql/game.generated";
import { localDateTimeIn } from "@/lib/game-date";
import type { UserRef } from "@/lib/types/game";
import { TEST_BACKEND_USER_ID } from "../test-ids";
import { emptyConnection } from "./connection";

export const MADE_UP_TOKEN = "made-up-link-token";

export type MockGame = Omit<NonNullable<GamePageQuery["game"]>, "stats">;

type MockAnswers = Pick<MockGame, Extract<keyof MockGame, `can${Capitalize<string>}`>>;

export type MockSide = MockGame["sides"][number];

export function participationTypeOf(metadata: MockGame["metadata"]): MockGame["participationType"] {
  return (Object.values(metadata) as unknown[]).includes("SINGLES") ? "INDIVIDUAL" : "TEAM";
}

export const nothingAllowed = {
  canUpdate: false,
  canSetVisibility: false,
  canChangeGroup: false,
  canDelete: false,
  canStart: false,
  canEnd: false,
  canCancel: false,
  canResume: false,
  canFinalizeResults: false,
  canUnfinalizeResults: false,
  canManageEditors: false,
  canInvite: false,
  canAddParticipants: false,
  canManageSides: false,
  canAddTeam: false,
  canEnterResult: false,
  canRecordWithoutScore: false,
  canReportResult: false,
  canSettleResult: false,
  canConfirmResult: false,
  canDisputeResult: false,
  canWithdrawResult: false,
  canReopenResult: false,
  canForfeit: false,
  canEnterStats: false,
  canEnterOwnStats: false,
  canAddMedia: false,
  canModerateMedia: false,
  canJoin: false,
  canLeave: false,
  canAnswer: false,
  canBringGuest: false,
} satisfies MockAnswers;

export type MockResult = NonNullable<MockGame["result"]>;

export function mockResult(overrides: Partial<MockResult> = {}): MockResult {
  return { state: "FINAL", isStated: false, waiting: null, ...overrides };
}

export function mockEnd({
  gameStatus,
  sides,
}: {
  gameStatus: MockGame["gameStatus"];
  sides: { id: string; score: Parameters<typeof totalOf>[0] }[];
}) {
  const isOver = gameStatus === "COMPLETE";
  const [totalA, totalB] = sides.map(({ score }) => totalOf(score) ?? 0);
  const winner = totalA > totalB ? sides[0] : sides[1];
  return {
    result: isOver ? mockResult() : null,
    winnerSide: isOver && sides.length === 2 && totalA !== totalB ? { id: winner.id } : null,
  };
}

function ownerCan({
  gameStatus,
  startDate,
  recording,
  participationType,
  sides,
}: Pick<
  MockGame,
  "gameStatus" | "startDate" | "recording" | "participationType" | "sides"
>): MockAnswers {
  const isPlanned = recording === null;
  const isOff = gameStatus === "CANCELLED";
  const isScheduled = gameStatus === "SCHEDULED";
  const isInProgress = gameStatus === "IN_PROGRESS";
  const isComplete = gameStatus === "COMPLETE";
  const hasStarted = isInProgress || isComplete;
  const isSingles = participationType === "INDIVIDUAL";
  const isFull = sides.length >= 2;
  const viewerPlays = sides
    .flatMap(({ athletes }) => athletes)
    .some(({ person }) => person.user?.id === TEST_BACKEND_USER_ID);
  return {
    ...nothingAllowed,
    canUpdate: !isOff,
    canSetVisibility: !isOff,
    canDelete: true,
    canStart: isScheduled,
    canEnd: isInProgress,
    canCancel: isScheduled,
    canResume: gameStatus === "CANCELLED" && Date.parse(startDate) > Date.now(),
    canFinalizeResults: isComplete && isPlanned,
    canManageEditors: true,
    canInvite: isScheduled || isInProgress,
    canAddParticipants: !isOff,
    canManageSides: !isSingles && !isOff,
    canAddTeam: !isSingles && !isFull && !isOff,
    canEnterResult: hasStarted,
    canEnterStats: hasStarted,
    canAddMedia: hasStarted,
    canModerateMedia: true,
    canJoin: isSingles && !isFull && !viewerPlays && isPlanned && !isOff,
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

export function mockAnswers(overrides: Partial<MockGame["answers"]> = {}): MockGame["answers"] {
  return {
    count: { in: 0, notAnswered: null, cannot: null },
    waitingCount: 0,
    withoutSide: [],
    waiting: null,
    cannot: null,
    asked: null,
    ...overrides,
  };
}

export function startInNewYork(startDate: string) {
  const timeZone = "America/New_York";
  return { startDate, localStart: localDateTimeIn(new Date(startDate), timeZone), timeZone };
}

export const belongsToNothing = {
  belongsTo: "NOTHING",
  group: null,
  league: null,
  season: null,
} satisfies Partial<GameDetailFragment>;

export const belongsToGroup = {
  belongsTo: "GROUP",
  group: { id: "group-1", name: "Tuesday Hoops" },
  league: null,
  season: null,
} satisfies Partial<GameDetailFragment>;

export const belongsToSeason = {
  belongsTo: "SEASON",
  group: null,
  league: { id: "7", name: "City League" },
  season: { id: "71", name: "Fall 2026" },
} satisfies Partial<GameDetailFragment>;

export function mockGame(overrides: Partial<MockGame> = {}): MockGame {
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
  const game: Omit<MockGame, keyof MockAnswers> = {
    id: "game-1",
    revision: 0,
    ...startInNewYork(startDate),
    startDay: null,
    startedAt: null,
    recording: null,
    kind: null,
    ...belongsToNothing,
    sportType: "BASKETBALL",
    metadata,
    participationType: participationTypeOf(metadata),
    gameStatus,
    ...mockEnd({ gameStatus, sides }),
    cancelNote: null,
    description: "A test game",
    visibility: "PUBLIC",
    shareToken: null,
    statEntryMode: "OPEN",
    viewerAthlete: null,
    places: null,
    answers: mockAnswers(),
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
    sides,
    media: emptyConnection(),
    changes: null,
    ...overrides,
  };
  return { ...ownerCan(game), ...game };
}

export function eventGameOf(game: MockGame): GameDetailFragment {
  const { media: _media, changes: _changes, ...eventGame } = game;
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
    visibility: "LINK",
    shareToken: MADE_UP_TOKEN,
    description: null,
    sides: [
      mockSingles(mockUserRef("user-alice", "Alice Example"), { id: "side-alice" }),
      mockSingles(mockUserRef("user-bob", "Bob Example"), { id: "side-bob" }),
    ],
    ...overrides,
  });
}

export type MockUserRef = UserRef & { __typename: "User" };

export function mockUserRef(id: string, displayName: string): MockUserRef {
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

export type MockPerson = UserRef | PersonFragment;

export function mockGuest(name: string): PersonFragment {
  return { name, user: null };
}

export function athleteIdOf({ id }: Pick<UserRef, "id">): string {
  return `athlete-${id}`;
}

export const nameless: PersonFragment = { name: null, user: null };

export function mockAthletes(...people: MockPerson[]): MockSide["athletes"] {
  return people
    .map((each) => ("user" in each ? each : { name: each.displayName, user: each }))
    .map((person, index) => ({
      id: person.user ? athleteIdOf(person.user) : `athlete-at-${index}`,
      person,
      answer: "IN",
      broughtByViewer: false,
    }));
}

export function mockAskedAthletes(...people: MockPerson[]): MockSide["athletes"] {
  return mockAthletes(...people).map((athlete) => ({ ...athlete, answer: null }));
}

export function mockTeam(overrides?: Partial<MockSide>): MockSide {
  return {
    answers: { in: overrides?.athletes?.length ?? 0, notAnswered: null, cannot: null },
    cannot: null,
    id: "side-1",
    name: "Team A",
    leagueTeam: null,
    score: null,
    athletes: [],
    canJoin: false,
    canAnswer: false,
    canAddParticipants: false,
    ...overrides,
  };
}

export function mockSingles(
  person: MockPerson | null,
  overrides?: Partial<Omit<MockSide, "athletes">>,
): MockSide {
  const side = mockTeam({ name: null, ...overrides });
  const athletes = person ? mockAthletes(person) : [];
  return {
    ...side,
    athletes: athletes.map((athlete) => ({
      ...athlete,
      id: athlete.person.user ? athlete.id : `athlete-on-${side.id}`,
    })),
  };
}
