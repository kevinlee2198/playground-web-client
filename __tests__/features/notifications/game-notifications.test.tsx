import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/features/people/actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { NotificationItem } from "@/features/notifications/notification-item";
import { GameAnswer, GameStatus, SportType } from "@/graphql/enums.generated";
import type {
  NotificationEntry_GameResumedNotification_Fragment as GameResumedNotification,
  NotificationEntry_GamesChangedNotification_Fragment as GamesChangedNotification,
  NotificationEntry_GameCancelledNotification_Fragment as GameCancelledNotification,
  NotificationEntry_GameInvitationReceivedNotification_Fragment as GameInvitationReceivedNotification,
  NotificationEntry_GameRescheduledNotification_Fragment as GameRescheduledNotification,
  NotificationEntry_GameStartedNotification_Fragment as GameStartedNotification,
  NotificationEntryFragment,
} from "@/features/notifications/notification-item.generated";

type PlannedGame = NonNullable<GameCancelledNotification["game"]>;

const sunday: PlannedGame = {
  id: "42",
  sportType: SportType.SOCCER,
  startDate: "2026-11-23T03:00:00Z",
  localStart: "2026-11-22T22:00",
  startDay: null,
  timeZone: "America/New_York",
};

function renderItem(notification: NotificationEntryFragment) {
  return renderWithMessages(<NotificationItem notification={notification} isNew readAgain={vi.fn()} />);
}

function gameStarted(
  overrides: Partial<GameStartedNotification> = {},
): GameStartedNotification {
  return {
    __typename: "GameStartedNotification",
    id: "notif-1",
    isRead: false,
    createdDate: new Date().toISOString(),
    game: { id: "42", sportType: SportType.BASKETBALL },
    ...overrides,
  };
}

function invitationReceived(
  overrides: Partial<GameInvitationReceivedNotification> = {},
): GameInvitationReceivedNotification {
  return {
    __typename: "GameInvitationReceivedNotification",
    id: "notif-2",
    isRead: false,
    createdDate: new Date().toISOString(),
    inviter: { displayName: "Alice" },
    game: { ...sunday, gameStatus: GameStatus.SCHEDULED, viewerAthlete: { answer: null } },
    ...overrides,
  };
}

function gameRescheduled(
  overrides: Partial<GameRescheduledNotification> = {},
): GameRescheduledNotification {
  return {
    __typename: "GameRescheduledNotification",
    id: "notif-4",
    isRead: false,
    createdDate: new Date().toISOString(),
    previousStartDate: "2026-11-20T18:00:00Z",
    game: {
      ...sunday,
      gameStatus: GameStatus.SCHEDULED,
      viewerAthlete: { answer: GameAnswer.IN },
    },
    ...overrides,
  };
}

function gameResumed(game: GameResumedNotification["game"]): GameResumedNotification {
  return {
    __typename: "GameResumedNotification",
    id: "notif-6",
    isRead: false,
    createdDate: new Date().toISOString(),
    game,
  };
}

function gamesChanged(
  overrides: Partial<GamesChangedNotification> = {},
): GamesChangedNotification {
  return {
    __typename: "GamesChangedNotification",
    id: "notif-7",
    isRead: false,
    createdDate: new Date().toISOString(),
    group: { id: "group-1", name: "Tuesday Hoops" },
    newSeries: null,
    games: [
      { ...sunday, gameStatus: GameStatus.SCHEDULED },
      {
        ...sunday,
        id: "43",
        startDate: "2026-11-30T03:00:00Z",
        localStart: "2026-11-29T22:00",
        gameStatus: GameStatus.CANCELLED,
      },
    ],
    ...overrides,
  };
}

function gameCancelled(
  overrides: Partial<GameCancelledNotification> = {},
): GameCancelledNotification {
  return {
    __typename: "GameCancelledNotification",
    id: "notif-5",
    isRead: false,
    createdDate: new Date().toISOString(),
    game: { ...sunday, sportType: SportType.VOLLEYBALL },
    ...overrides,
  };
}

describe("GameStartedNotification", () => {
  it("names the sport and links to the game", () => {
    renderItem(gameStarted());

    expect(screen.getByText("Game Started")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent("A Basketball game has started");
  });

  it("says a game has started, without a link, when the game is gone", () => {
    renderItem(gameStarted({ game: null }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Game Started")).toBeInTheDocument();
    expect(screen.getByText("A game has started")).toBeInTheDocument();
  });
});

describe("GameInvitationReceivedNotification", () => {
  const asks = "Alice asks: are you in? Soccer, Nov 22 · 10:00 PM";
  const invited = "Alice invited you to a Soccer game on Nov 22 · 10:00 PM";

  it.each([
    { who: "somebody who has not answered", viewerAthlete: { answer: null }, sentence: asks },
    { who: "somebody who is in", viewerAthlete: { answer: GameAnswer.IN }, sentence: invited },
    { who: "somebody who can't", viewerAthlete: { answer: GameAnswer.OUT }, sentence: invited },
    { who: "nobody when it was taken back", viewerAthlete: null, sentence: invited },
    {
      who: "nobody once it started",
      viewerAthlete: { answer: null },
      startsInMs: -60_000,
      sentence: invited,
    },
    {
      who: "nobody while it is cancelled",
      viewerAthlete: { answer: null },
      gameStatus: GameStatus.CANCELLED,
      sentence: invited,
    },
  ])(
    "names the inviter and leads to the game, and asks $who",
    ({ viewerAthlete, sentence, startsInMs = 3_600_000, gameStatus = GameStatus.SCHEDULED }) => {
      const startDate = new Date(Date.now() + startsInMs).toISOString();
      renderItem(
        invitationReceived({ game: { ...sunday, startDate, gameStatus, viewerAthlete } }),
      );

      expect(screen.getByText("Game Invitation")).toBeInTheDocument();
      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "/game/42");
      expect(link).toHaveTextContent(sentence);
      expect(screen.getByText("Alice").tagName).toBe("STRONG");
    },
  );

  it("names the inviter and says a game, without a link, when the game is gone", () => {
    renderItem(invitationReceived({ game: null }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Game Invitation")).toBeInTheDocument();
    expect(screen.getByText(/invited you to/)).toHaveTextContent(/^Alice invited you to a game$/);
    expect(screen.getByText("Alice").tagName).toBe("STRONG");
  });
});

describe("GameRescheduledNotification", () => {
  it("says the new day and hour at the place, and links to the game", () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    renderItem(gameRescheduled());
    vi.unstubAllEnvs();

    expect(screen.getByText("Game Moved")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent("Soccer: Moved to Nov 22 · 10:00 PM");
  });

  it.each([
    { who: "somebody asked who has no place yet", viewerAthlete: null, asks: true },
    { who: "somebody whose answer was emptied", viewerAthlete: { answer: null }, asks: true },
    { who: "somebody who is in", viewerAthlete: { answer: GameAnswer.IN }, asks: false },
    { who: "somebody who waits", viewerAthlete: { answer: GameAnswer.WAITING }, asks: false },
    { who: "somebody who can't", viewerAthlete: { answer: GameAnswer.OUT }, asks: false },
    { who: "nobody once it started", viewerAthlete: null, startsInMs: -60_000, asks: false },
    {
      who: "nobody while it is cancelled",
      viewerAthlete: null,
      gameStatus: GameStatus.CANCELLED,
      asks: false,
    },
  ])(
    "asks whether they are in: $who, $asks",
    ({ viewerAthlete, asks, startsInMs = 3_600_000, gameStatus = GameStatus.SCHEDULED }) => {
      const { game } = gameRescheduled();
      const startDate = new Date(Date.now() + startsInMs).toISOString();
      renderItem(
        gameRescheduled({ game: { ...game!, startDate, gameStatus, viewerAthlete } }),
      );

      expect(screen.getByRole("link")).toHaveTextContent(
        asks ? /Moved to Nov 22 · 10:00 PM\. Are you in\?/ : /Moved to Nov 22 · 10:00 PM(?!\.)/,
      );
    },
  );

  it("says the place has changed when the start is the same", () => {
    renderItem(gameRescheduled({ previousStartDate: null }));

    expect(screen.getByText("Game Moved")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent(
      "The place of a Soccer game on Nov 22 · 10:00 PM has changed",
    );
  });

  it.each([
    ["start", "2026-11-20T18:00:00Z", "A game was moved to another time"],
    ["place", null, "The place of a game has changed"],
  ])(
    "says the %s has changed, without a link, when the game is gone",
    (_, previousStartDate, sentence) => {
      renderItem(gameRescheduled({ game: null, previousStartDate }));

      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(screen.getByText("Game Moved")).toBeInTheDocument();
      expect(screen.getByText(sentence)).toBeInTheDocument();
    },
  );
});

describe("GameCancelledNotification", () => {
  it("names the sport, the day and the hour, and links to the game", () => {
    renderItem(gameCancelled());

    expect(screen.getByText("Game Cancelled")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent(
      "A Volleyball game on Nov 22 · 10:00 PM was cancelled",
    );
  });

  it("says a game was cancelled, without a link, when the game is gone", () => {
    renderItem(gameCancelled({ game: null }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Game Cancelled")).toBeInTheDocument();
    expect(screen.getByText("A game was cancelled")).toBeInTheDocument();
  });
});

describe("GameResumedNotification", () => {
  it.each([
    { when: "while it is ahead", asks: true },
    { when: "once it started", startsInMs: -60_000, asks: false },
    { when: "when it was cancelled again", gameStatus: GameStatus.CANCELLED, asks: false },
  ])(
    "names the game and links to it, and asks who is still coming $when: $asks",
    ({ startsInMs = 3_600_000, gameStatus = GameStatus.SCHEDULED, asks }) => {
      const startDate = new Date(Date.now() + startsInMs).toISOString();
      renderItem(gameResumed({ ...sunday, startDate, gameStatus }));

      expect(screen.getByText("On After All")).toBeInTheDocument();
      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "/game/42");
      expect(link).toHaveTextContent("Soccer, Nov 22 · 10:00 PM: It's on after all");
      expect(screen.queryByText(/Still coming\?/) !== null).toBe(asks);
    },
  );

  it("says a game is on after all, without a link, when the game is gone", () => {
    renderItem(gameResumed(null));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("A game is on after all")).toBeInTheDocument();
  });
});

describe("GamesChangedNotification", () => {
  it("names the group and leads to each game as it is now", () => {
    renderItem(gamesChanged());

    expect(screen.getByText("Games Changed")).toBeInTheDocument();
    expect(screen.getByText("Tuesday Hoops").parentElement).toHaveTextContent(
      "Games of Tuesday Hoops have changed",
    );
    const links = screen.getAllByRole("link");
    expect(links.map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["/game/42", "Nov 22 · 10:00 PM"],
      ["/game/43", "Nov 29 · 10:00 PM Cancelled"],
    ]);
  });

  it("says that a game has changed when it is only one", () => {
    renderItem(gamesChanged({ games: gamesChanged().games.slice(0, 1) }));

    expect(screen.getByText("Tuesday Hoops").parentElement).toHaveTextContent(
      "A game of Tuesday Hoops has changed",
    );
  });

  it("says that the weekly game has other days, and leads to the group and to each game", () => {
    renderItem(gamesChanged({ newSeries: { id: "series-2" } }));

    expect(screen.getByText("Tuesday Hoops").parentElement).toHaveTextContent(
      "The weekly game of Tuesday Hoops has other days now",
    );
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/group/group-1",
      "/game/42",
      "/game/43",
    ]);
  });

  it("still says so without a group and without a game to open", () => {
    renderItem(gamesChanged({ group: null, games: [] }));

    expect(screen.getByText("Games of a group have changed")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

it("says only that there is a new notification for a kind it has no sentence for", () => {
  renderItem({
    __typename: "GameScheduledNotification",
    id: "notif-3",
    isRead: false,
    createdDate: new Date().toISOString(),
  });

  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByText("You have a new notification")).toBeInTheDocument();
});

it("has nothing to press when the game is gone", () => {
  renderItem(gameStarted({ game: null }));

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
