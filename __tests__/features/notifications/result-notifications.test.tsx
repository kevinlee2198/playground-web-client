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

it.each<[string, NotificationEntryFragment, string]>([
  [
    "a score that I am asked to confirm",
    noticeOfReported(),
    "Reds 21, Blues 18. Right?",
  ],
  [
    "a score that I am asked to confirm and that counts by itself on a day",
    noticeOfReported({ game: { result: countsByItself } }),
    "Reds 21, Blues 18. Right? Final Thursday 7:05 PM unless somebody objects.",
  ],
  [
    "a score that waits for the other team, because mine answered with another one",
    noticeOfReported({ game: { result: countsByItself, viewerScoreStep: null } }),
    "Ann sent the score of a Soccer game on Nov 22 · 10:00 PM",
  ],
  [
    "a score that the teams disagree about and an admin decides",
    noticeOfReported({ game: { viewerScoreStep: "DECIDE" } }),
    "Ann sent the score of a Soccer game on Nov 22 · 10:00 PM",
  ],
  [
    "a score by somebody unnamed that nobody waits for any more",
    noticeOfReported({
      reporter: unnamed,
      game: { result: { waiting: null }, viewerScoreStep: null },
    }),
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

  [
    "a confirmed score, without the numbers, which may be others by now",
    noticeOfConfirmed(),
    "The score of a Soccer game on Nov 22 · 10:00 PM was confirmed by Ann",
  ],
  [
    "a score confirmed by somebody unnamed",
    noticeOfConfirmed({ confirmedBy: unnamed }),
    "The score of a Soccer game on Nov 22 · 10:00 PM was confirmed by Athlete",
  ],
  [
    "a score confirmed by nobody",
    noticeOfConfirmed({ confirmedBy: null }),
    "The score of a Soccer game on Nov 22 · 10:00 PM was confirmed. Nobody objected for 7 days.",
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
