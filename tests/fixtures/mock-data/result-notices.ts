import type {
  ResultNotification_GameForfeitedNotification_Fragment as Forfeited,
  ResultNotification_GameResultConfirmedNotification_Fragment as Confirmed,
  ResultNotification_GameResultDisputedNotification_Fragment as Disputed,
  ResultNotification_GameResultReopenedNotification_Fragment as Reopened,
  ResultNotification_GameResultReportedNotification_Fragment as Reported,
} from "@/features/notifications/result-notification.generated";

type GameOf<TNotice extends { game: object | null }> = NonNullable<TNotice["game"]>;

type Overrides<TNotice extends { game: object | null }> = Partial<Omit<TNotice, "game">> & {
  game?: Partial<GameOf<TNotice>> | null;
};

const plan = {
  id: "42",
  sportType: "SOCCER" as const,
  startDate: "2026-11-23T03:00:00Z",
  localStart: "2026-11-22T22:00",
  startDay: null,
  timeZone: "America/New_York",
};

const points = (total: number) => ({ __typename: "PointsScore" as const, points: total });

export const scoredSides: GameOf<Confirmed>["sides"] = [
  { id: "reds", name: "Reds", athletes: [], score: points(21) },
  { id: "blues", name: "Blues", athletes: [], score: points(18) },
];

const entry = { isRead: false, createdDate: "2026-11-20T09:00:00.123456Z" };

function withGame<TGame extends object>(game: TGame, overrides?: Partial<TGame> | null) {
  return overrides === null ? null : { ...game, ...overrides };
}

export function noticeOfReported({ game, ...overrides }: Overrides<Reported> = {}) {
  return {
    __typename: "GameResultReportedNotification" as const,
    id: "notif-reported",
    ...entry,
    reporter: { name: "Ann" },
    ...overrides,
    game: withGame<GameOf<Reported>>(
      {
        ...plan,
        participationType: "TEAM",
        sides: scoredSides,
        result: { waiting: { countsAt: null } },
      },
      game,
    ),
  };
}

export function noticeOfDisputed({ game, ...overrides }: Overrides<Disputed> = {}) {
  return {
    __typename: "GameResultDisputedNotification" as const,
    id: "notif-disputed",
    ...entry,
    disputedBy: { name: "Ann" },
    note: null,
    ...overrides,
    game: withGame<GameOf<Disputed>>(plan, game),
  };
}

export function noticeOfConfirmed({ game, ...overrides }: Overrides<Confirmed> = {}) {
  return {
    __typename: "GameResultConfirmedNotification" as const,
    id: "notif-confirmed",
    ...entry,
    confirmedBy: { name: "Ann" },
    ...overrides,
    game: withGame<GameOf<Confirmed>>(
      { ...plan, participationType: "TEAM", sides: scoredSides, result: { state: "FINAL" } },
      game,
    ),
  };
}

export function noticeOfReopened({ game, ...overrides }: Overrides<Reopened> = {}) {
  return {
    __typename: "GameResultReopenedNotification" as const,
    id: "notif-reopened",
    ...entry,
    reopenedBy: { name: "Ann" },
    reason: "Wrong court.",
    ...overrides,
    game: withGame<GameOf<Reopened>>({ ...plan, gameStatus: "COMPLETE" }, game),
  };
}

export function noticeOfForfeited({ game, ...overrides }: Overrides<Forfeited> = {}) {
  return {
    __typename: "GameForfeitedNotification" as const,
    id: "notif-forfeited",
    ...entry,
    ...overrides,
    game: withGame<GameOf<Forfeited>>(
      {
        ...plan,
        participationType: "TEAM",
        sides: [
          { id: "reds", name: "Reds", athletes: [] },
          { id: "blues", name: "Blues", athletes: [] },
        ],
        result: { state: "FORFEIT", isStated: false },
        winnerSide: { id: "reds" },
      },
      game,
    ),
  };
}
