import { screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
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
import { GameAnswer, GameKind, GameStatus, SportType } from "@/graphql/enums.generated";
import type {
  NotificationEntry_AthleteCannotComeNotification_Fragment as AthleteCannotComeNotification,
  NotificationEntry_GameQuestionNotification_Fragment as GameQuestionNotification,
  NotificationEntry_GameReminderNotification_Fragment as GameReminderNotification,
  NotificationEntry_PlaceFreeNotification_Fragment as PlaceFreeNotification,
  NotificationEntry_YourAnswerChangedNotification_Fragment as YourAnswerChangedNotification,
  NotificationEntryFragment,
} from "@/features/notifications/notification-item.generated";

const THE_DAY_BEFORE = "2026-11-22T04:30:00Z";
const THE_SAME_DAY = "2026-11-22T15:00:00Z";
const AFTER_THE_START = "2026-11-23T03:30:00Z";

const entry = { id: "notif-1", isRead: false, createdDate: "2026-11-21T03:00:00Z" };

const sunday = {
  id: "42",
  sportType: SportType.SOCCER,
  startDate: "2026-11-23T03:00:00Z",
  localStart: "2026-11-22T22:00",
  startDay: null,
  timeZone: "America/New_York",
  gameStatus: GameStatus.SCHEDULED,
};

const peopleWhoAnswered = [
  ["somebody who is in", { answer: GameAnswer.IN }],
  ["somebody who waits", { answer: GameAnswer.WAITING }],
  ["somebody who can't", { answer: GameAnswer.OUT }],
] as const;

function renderItem(notification: NotificationEntryFragment) {
  renderWithMessages(<NotificationItem notification={notification} isNew readAgain={vi.fn()} />);
}

function expectLinkToTheGame(sentence: string) {
  const link = screen.getByRole("link");
  expect(link).toHaveAttribute("href", "/game/42");
  expect(
    within(link).getByText(
      (_, element) => element?.tagName === "SPAN" && element.textContent === sentence,
    ),
  ).toBeInTheDocument();
}

function expectNoLinkBut(sentence: string) {
  expect(screen.getByText(sentence)).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(THE_DAY_BEFORE) });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GameQuestionNotification", () => {
  function question(
    overrides: Partial<NonNullable<GameQuestionNotification["game"]>> = {},
  ): GameQuestionNotification {
    return {
      __typename: "GameQuestionNotification",
      ...entry,
      game: { ...sunday, viewerAthlete: null, ...overrides },
    };
  }

  it.each([
    ["without a place", null],
    ["with a place and no answer", { answer: null }],
  ])("asks somebody %s, and leads to the game", (_, viewerAthlete) => {
    renderItem(question({ viewerAthlete }));

    expect(screen.getByText("Game Question")).toBeInTheDocument();
    expectLinkToTheGame("Soccer: Are you in on Nov 22 · 10:00 PM?");
  });

  it.each(peopleWhoAnswered)("does not ask %s again", (_, viewerAthlete) => {
    renderItem(question({ viewerAthlete }));

    expectLinkToTheGame("You were asked about a Soccer game on Nov 22 · 10:00 PM");
    expect(screen.queryByText(/Are you in/)).not.toBeInTheDocument();
  });

  it("does not ask about a cancelled game", () => {
    renderItem(question({ gameStatus: GameStatus.CANCELLED }));

    expectLinkToTheGame("You were asked about a Soccer game on Nov 22 · 10:00 PM");
  });

  it("does not ask once the game has started", () => {
    vi.setSystemTime(AFTER_THE_START);
    renderItem(question());

    expectLinkToTheGame("You were asked about a Soccer game on Nov 22 · 10:00 PM");
  });

  it("still says so, without a link, when the game is gone", () => {
    renderItem({ ...question(), game: null });

    expectNoLinkBut("You were asked about a game");
  });
});

describe("GameReminderNotification", () => {
  function reminder(
    overrides: Partial<NonNullable<GameReminderNotification["game"]>> = {},
  ): GameReminderNotification {
    return {
      __typename: "GameReminderNotification",
      ...entry,
      game: {
        ...sunday,
        kind: null,
        viewerAthlete: { answer: GameAnswer.IN },
        answers: { count: { in: 9 } },
        ...overrides,
      },
    };
  }

  it.each([
    ["who is in", {}],
    ["whose team counts on them", { kind: GameKind.REGULAR, viewerAthlete: { answer: null } }],
  ])("asks somebody %s whether they still come, and leads to the game", (_, overrides) => {
    renderItem(reminder(overrides));

    expect(screen.getByText("Game Reminder")).toBeInTheDocument();
    expectLinkToTheGame("Soccer: Tomorrow 10:00 PM. 9 in. Still coming?");
  });

  it("goes by the day at the place, not on the reader's device, to say tomorrow", () => {
    vi.setSystemTime("2026-11-21T16:00:00Z");
    renderItem(
      reminder({
        startDate: "2026-11-22T10:00:00Z",
        localStart: "2026-11-22T19:00",
        timeZone: "Asia/Tokyo",
      }),
    );

    expectLinkToTheGame("Soccer: Nov 22 · 7:00 PM. 9 in. Still coming?");
  });

  it("says the date when it is read on the day of the game", () => {
    vi.setSystemTime(THE_SAME_DAY);
    renderItem(reminder());

    expectLinkToTheGame("Soccer: Nov 22 · 10:00 PM. 9 in. Still coming?");
  });

  it.each([
    ["who can't", { viewerAthlete: { answer: GameAnswer.OUT } }],
    ["who waits", { viewerAthlete: { answer: GameAnswer.WAITING } }],
    ["who has no place any more", { viewerAthlete: null }],
    ["whose answer was emptied by a move to another day", { viewerAthlete: { answer: null } }],
    ["whose game is cancelled", { gameStatus: GameStatus.CANCELLED }],
  ])("does not ask somebody %s", (_, overrides) => {
    renderItem(reminder(overrides));

    expectLinkToTheGame("You were reminded of a Soccer game on Nov 22 · 10:00 PM");
    expect(screen.queryByText(/Still coming/)).not.toBeInTheDocument();
  });

  it("still says so, without a link, when the game is gone", () => {
    renderItem({ ...reminder(), game: null });

    expectNoLinkBut("You were reminded of a game");
  });
});

describe("YourAnswerChangedNotification", () => {
  const ben = { displayName: "Ben" };

  function gameWith(answer: GameAnswer | null, overrides = {}) {
    return { ...sunday, viewerAthlete: answer && { answer }, ...overrides };
  }

  const nextSunday = {
    id: "43",
    startDate: "2026-11-30T03:00:00Z",
    localStart: "2026-11-29T22:00",
  };

  function answerChanged(
    overrides: Partial<YourAnswerChangedNotification> = {},
  ): YourAnswerChangedNotification {
    return {
      __typename: "YourAnswerChangedNotification",
      ...entry,
      answer: GameAnswer.IN,
      changedBy: null,
      games: [gameWith(GameAnswer.IN)],
      ...overrides,
    };
  }

  it.each([
    [GameAnswer.IN, "You're in: Soccer, Nov 22 · 10:00 PM"],
    [GameAnswer.OUT, "You're not in: Soccer, Nov 22 · 10:00 PM"],
  ])("says %s without a reason when nobody is named, and leads to the game", (answer, sentence) => {
    renderItem(answerChanged({ answer, games: [gameWith(answer)] }));

    expect(screen.getByText("Your Answer Changed")).toBeInTheDocument();
    expectLinkToTheGame(sentence);
  });

  it.each([
    [GameAnswer.IN, "Ben put you in: Soccer, Nov 22 · 10:00 PM"],
    [GameAnswer.OUT, "Ben took you off: Soccer, Nov 22 · 10:00 PM"],
  ])("names who changed it to %s", (answer, sentence) => {
    renderItem(answerChanged({ answer, changedBy: ben, games: [gameWith(answer)] }));

    expectLinkToTheGame(sentence);
  });

  it.each([
    ["can't", GameAnswer.IN, GameAnswer.OUT, "You're not in: Soccer, Nov 22 · 10:00 PM"],
    ["waits", GameAnswer.IN, GameAnswer.WAITING, "You're waiting: Soccer, Nov 22 · 10:00 PM"],
    ["has no place", GameAnswer.IN, null, "You're not in: Soccer, Nov 22 · 10:00 PM"],
    ["is in", GameAnswer.OUT, GameAnswer.IN, "You're in: Soccer, Nov 22 · 10:00 PM"],
  ])("says the answer of now when the person %s since", (_, answer, answerNow, sentence) => {
    renderItem(answerChanged({ answer, changedBy: ben, games: [gameWith(answerNow)] }));

    expectLinkToTheGame(sentence);
  });

  it.each([
    [GameAnswer.IN, null, "Your answer to 2 games has changed"],
    [GameAnswer.OUT, null, "Your answer to 2 games has changed"],
    [GameAnswer.IN, ben, "Ben put you in 2 games"],
    [GameAnswer.OUT, ben, "Ben took you off 2 games"],
  ])("leads to each of several games, for %s by %o", (answer, changedBy, sentence) => {
    renderItem(
      answerChanged({
        answer,
        changedBy,
        games: [gameWith(answer), gameWith(answer, nextSunday)],
      }),
    );

    expect(
      screen.getByText((_, element) => element?.tagName === "SPAN" && element.textContent === sentence),
    ).toBeInTheDocument();
    const state = answer === GameAnswer.IN ? "You're in" : "You're not in";
    const links = screen.getAllByRole("link");
    expect(links.map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["/game/42", `Nov 22 · 10:00 PM ${state}`],
      ["/game/43", `Nov 29 · 10:00 PM ${state}`],
    ]);
  });

  it("says of each of several games what is true now", () => {
    renderItem(
      answerChanged({
        games: [
          gameWith(GameAnswer.OUT),
          gameWith(GameAnswer.IN, { ...nextSunday, gameStatus: GameStatus.CANCELLED }),
        ],
      }),
    );

    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Nov 22 · 10:00 PM You're not in",
      "Nov 29 · 10:00 PM Cancelled",
    ]);
  });

  it("does not say that the reader is in when the game is cancelled", () => {
    renderItem(
      answerChanged({ games: [gameWith(GameAnswer.IN, { gameStatus: GameStatus.CANCELLED })] }),
    );

    expectLinkToTheGame("Your answer has changed: Soccer, Nov 22 · 10:00 PM");
    expect(screen.queryByText(/You're in/)).not.toBeInTheDocument();
  });

  it("does not say that the reader is in once the games have started", () => {
    vi.setSystemTime(AFTER_THE_START);
    renderItem(
      answerChanged({ games: [gameWith(GameAnswer.IN), gameWith(GameAnswer.IN, nextSunday)] }),
    );

    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Nov 22 · 10:00 PM",
      "Nov 29 · 10:00 PM You're in",
    ]);
  });

  it.each([null, ben])("still says so, without a link, when every game is gone, by %o", (changedBy) => {
    renderItem(answerChanged({ changedBy, games: [] }));

    expectNoLinkBut("Your answer to a game has changed");
  });
});

describe("PlaceFreeNotification", () => {
  function placeFree(game: PlaceFreeNotification["game"]): PlaceFreeNotification {
    return { __typename: "PlaceFreeNotification", ...entry, game };
  }

  it("says that a place came free, and leads to the game", () => {
    renderItem(placeFree(sunday));

    expect(screen.getByText("Waiting List")).toBeInTheDocument();
    expectLinkToTheGame("Soccer, Nov 22 · 10:00 PM: A place came free");
  });

  it("still says so, without a link, when the game is gone", () => {
    renderItem(placeFree(null));

    expectNoLinkBut("A place came free in a game");
  });
});

describe("AthleteCannotComeNotification", () => {
  function cannotCome(
    overrides: Partial<AthleteCannotComeNotification> = {},
    gameOverrides: Partial<NonNullable<AthleteCannotComeNotification["game"]>> = {},
  ): AthleteCannotComeNotification {
    return {
      __typename: "AthleteCannotComeNotification",
      ...entry,
      user: { displayName: "Ben" },
      game: { ...sunday, places: 10, answers: { count: { in: 9 } }, ...gameOverrides },
      ...overrides,
    };
  }

  it("names the player and says how many are in, and leads to the game", () => {
    renderItem(cannotCome());

    expect(screen.getByText("Can't Come")).toBeInTheDocument();
    expectLinkToTheGame("Soccer, Nov 22 · 10:00 PM: Ben can't make it. 9 of 10 in.");
  });

  it("says how many are in when the game has no limit", () => {
    renderItem(cannotCome({}, { places: null }));

    expectLinkToTheGame("Soccer, Nov 22 · 10:00 PM: Ben can't make it. 9 in.");
  });

  it("leaves the number out when the game is cancelled", () => {
    renderItem(cannotCome({}, { gameStatus: GameStatus.CANCELLED }));

    expectLinkToTheGame("Soccer, Nov 22 · 10:00 PM: Ben can't make it");
    expect(screen.queryByText(/9 of 10/)).not.toBeInTheDocument();
  });

  it("leaves the number out once the game has started", () => {
    vi.setSystemTime(AFTER_THE_START);
    renderItem(cannotCome());

    expectLinkToTheGame("Soccer, Nov 22 · 10:00 PM: Ben can't make it");
  });

  it("says somebody when the player is not shown", () => {
    renderItem(cannotCome({ user: null }));

    expectLinkToTheGame("Soccer, Nov 22 · 10:00 PM: Somebody can't make it. 9 of 10 in.");
  });

  it.each([
    ["Ben", { displayName: "Ben" }],
    ["Somebody", null],
  ])("still says that %s can't, without a link, when the game is gone", (name, user) => {
    renderItem(cannotCome({ user, game: null }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "SPAN" && element.textContent === `${name} can't make it to a game`,
      ),
    ).toBeInTheDocument();
  });
});
