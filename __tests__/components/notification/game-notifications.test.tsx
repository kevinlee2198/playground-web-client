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

vi.mock("@/components/profile/actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { NotificationItem } from "@/components/notification/notification-item";
import { SportType } from "@/graphql/enums.generated";
import type {
  NotificationEntry_GameCancelledNotification_Fragment as GameCancelledNotification,
  NotificationEntry_GameInvitationReceivedNotification_Fragment as GameInvitationReceivedNotification,
  NotificationEntry_GameRescheduledNotification_Fragment as GameRescheduledNotification,
  NotificationEntry_GameStartedNotification_Fragment as GameStartedNotification,
  NotificationEntryFragment,
} from "@/components/notification/notification-item.generated";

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
    game: { id: "42", sportType: SportType.TENNIS },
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
      id: "42",
      sportType: SportType.SOCCER,
      startDate: "2026-11-23T03:00:00Z",
      localStart: "2026-11-22T22:00",
      startDay: null,
      timeZone: "America/New_York",
    },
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
    game: {
      id: "42",
      sportType: SportType.VOLLEYBALL,
      startDate: "2026-11-23T03:00:00Z",
      localStart: "2026-11-22T22:00",
      startDay: null,
      timeZone: "America/New_York",
    },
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
  it("names the inviter and the sport and links to the game", () => {
    renderItem(invitationReceived());

    expect(screen.getByText("Game Invitation")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent("Alice invited you to a Tennis game");
    expect(screen.getByText("Alice").tagName).toBe("STRONG");
  });

  it("names the inviter and says the game is no longer available, without a link, when the game is gone", () => {
    renderItem(invitationReceived({ game: null }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Game Invitation")).toBeInTheDocument();
    expect(screen.getByText(/invited you to/)).toHaveTextContent(
      "Alice invited you to a game that's no longer available",
    );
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
    expect(link).toHaveTextContent(
      "A Soccer game you play in was moved to Nov 22 · 10:00 PM",
    );
  });

  it("says only the day of a game without a time", () => {
    renderItem(
      gameRescheduled({
        game: {
          id: "42",
          sportType: SportType.SOCCER,
          startDate: "2026-11-21T11:00:00Z",
          localStart: "2026-11-22T00:00",
          startDay: "2026-11-22",
          timeZone: "Pacific/Auckland",
        },
      }),
    );

    expect(screen.getByText(/was moved to/)).toHaveTextContent(/moved to Nov 22$/);
  });

  it("says the place has changed when the start is the same", () => {
    renderItem(gameRescheduled({ previousStartDate: null }));

    expect(screen.getByText("Game Moved")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent(
      "The place of a Soccer game you play in on Nov 22 · 10:00 PM has changed",
    );
  });

  it.each([
    ["start", "2026-11-20T18:00:00Z", "A game you play in was moved to another time"],
    ["place", null, "The place of a game you play in has changed"],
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
      "A Volleyball game you play in on Nov 22 · 10:00 PM was cancelled",
    );
  });

  it("says a game was cancelled, without a link, when the game is gone", () => {
    renderItem(gameCancelled({ game: null }));

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Game Cancelled")).toBeInTheDocument();
    expect(screen.getByText("A game you play in was cancelled")).toBeInTheDocument();
  });
});

it("says only that there is a new notification for a kind it has no sentence for", () => {
  renderItem({
    __typename: "GameReminderNotification",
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
