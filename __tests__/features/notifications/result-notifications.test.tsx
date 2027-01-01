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
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { NotificationItem } from "@/features/notifications/notification-item";
import type { NotificationEntryFragment } from "@/features/notifications/notification-item.generated";
import {
  noticeOfConfirmed,
  noticeOfDisputed,
  noticeOfForfeited,
  noticeOfReopened,
  noticeOfReported,
  scoredSides,
} from "../../../tests/fixtures/mock-data/result-notices";

const unnamed = { name: null };

function show(notification: NotificationEntryFragment) {
  renderWithMessages(<NotificationItem notification={notification} isNew readAgain={vi.fn()} />);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T15:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

const countsByItself = { waiting: { countsAt: "2026-11-27T00:05:00Z" } };
const notConfirmed = { state: "NOT_CONFIRMED" as const };
const noScores = scoredSides.map((side) => ({ ...side, score: null }));

it.each<[string, NotificationEntryFragment, string]>([
  [
    "a score that waits for me",
    noticeOfReported(),
    "Reds 21, Blues 18. Right?",
  ],
  [
    "a score that waits for me and counts by itself on a day",
    noticeOfReported({ game: { result: countsByItself } }),
    "Reds 21, Blues 18. Right? Final Thursday 7:05 PM unless somebody objects.",
  ],
  [
    "a score that does not wait for me any more",
    noticeOfReported({ game: { result: { waiting: null } } }),
    "Ann sent the score of a Soccer game on Nov 22 · 10:00 PM",
  ],
  [
    "a score by somebody unnamed that does not wait for me any more",
    noticeOfReported({ reporter: unnamed, game: { result: { waiting: null } } }),
    "Athlete sent the score of a Soccer game on Nov 22 · 10:00 PM",
  ],
  ["a score in a game that is gone", noticeOfReported({ game: null }), "Ann sent the score of a game"],

  [
    "an objection",
    noticeOfDisputed(),
    "Ann said the score of a Soccer game on Nov 22 · 10:00 PM was wrong",
  ],
  [
    "an objection by somebody unnamed, with a note",
    noticeOfDisputed({ disputedBy: unnamed, note: "We had 19." }),
    "Athlete said the score of a Soccer game on Nov 22 · 10:00 PM was wrongWe had 19.",
  ],
  [
    "an objection in a game that is gone",
    noticeOfDisputed({ game: null }),
    "Ann said the score of a game was wrong",
  ],

  ["a confirmed score", noticeOfConfirmed(), "Reds 21, Blues 18. Confirmed by Ann"],
  [
    "a score confirmed by somebody unnamed",
    noticeOfConfirmed({ confirmedBy: unnamed }),
    "Reds 21, Blues 18. Confirmed by Athlete",
  ],
  [
    "a score confirmed by nobody",
    noticeOfConfirmed({ confirmedBy: null }),
    "Reds 21, Blues 18. Confirmed. Nobody objected for 7 days.",
  ],
  [
    "a confirmed score that was reopened since",
    noticeOfConfirmed({ game: { result: notConfirmed, sides: noScores } }),
    "The score of a Soccer game on Nov 22 · 10:00 PM was confirmed by Ann",
  ],
  [
    "a confirmed score in place of which another one waits",
    noticeOfConfirmed({ game: { result: notConfirmed } }),
    "The score of a Soccer game on Nov 22 · 10:00 PM was confirmed by Ann",
  ],
  [
    "a score confirmed by nobody in a game that is gone",
    noticeOfConfirmed({ confirmedBy: null, game: null }),
    "The score of a game was confirmed. Nobody objected for 7 days.",
  ],

  [
    "a reopened result",
    noticeOfReopened(),
    "Ann reopened the result of a Soccer game on Nov 22 · 10:00 PMWrong court.",
  ],
  [
    "a forfeit reopened by somebody unnamed before the start",
    noticeOfReopened({ reopenedBy: unnamed, game: { gameStatus: "SCHEDULED" } }),
    "Athlete reopened the result of a Soccer game on Nov 22 · 10:00 PM. It's on after all.Wrong court.",
  ],
  [
    "a reopened result of a game that is gone",
    noticeOfReopened({ game: null }),
    "Ann reopened the result of a gameWrong court.",
  ],

  [
    "a forfeit that one team won",
    noticeOfForfeited(),
    "Soccer, Nov 22 · 10:00 PM: Forfeit. Reds win.",
  ],
  [
    "a forfeit of both teams",
    noticeOfForfeited({ game: { winnerSide: null } }),
    "Soccer, Nov 22 · 10:00 PM: Forfeit. Both teams lose.",
  ],
  [
    "a forfeit that was taken back",
    noticeOfForfeited({ game: { result: null, winnerSide: null } }),
    "A Soccer game on Nov 22 · 10:00 PM was forfeited",
  ],
  ["a forfeit in a game that is gone", noticeOfForfeited({ game: null }), "A game was forfeited"],
])("says one sentence about %s", (_what, notification, sentence) => {
  show(notification);
  expect(
    screen.getByText(
      (_, element) => element?.tagName === "SPAN" && element.textContent === sentence,
    ),
  ).toBeInTheDocument();
});

describe.each([
  ["Score Sent", noticeOfReported],
  ["Score Called Wrong", noticeOfDisputed],
  ["Score Confirmed", noticeOfConfirmed],
  ["Result Reopened", noticeOfReopened],
  ["Game Forfeited", noticeOfForfeited],
])("%s", (title, notice) => {
  it("leads to its game", () => {
    show(notice());
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(within(link).getByText(title)).toBeInTheDocument();
  });

  it("leads nowhere when the game is gone", () => {
    show(notice({ game: null }));
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
