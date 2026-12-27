import { fireEvent, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

vi.mock("@/components/profile/follow-request-actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { NotificationItem } from "@/components/notification/notification-item";
import { SportType } from "@/graphql/enums.generated";
import type {
  NotificationEntry_GameInvitationReceivedNotification_Fragment as GameInvitationReceivedNotification,
  NotificationEntry_GameStartedNotification_Fragment as GameStartedNotification,
  NotificationEntryFragment,
} from "@/components/notification/notification-item.generated";

const onMarkAsRead = vi.fn();

function renderItem(notification: NotificationEntryFragment) {
  return renderWithMessages(
    <NotificationItem notification={notification} onMarkAsRead={onMarkAsRead} />,
  );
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

beforeEach(() => {
  onMarkAsRead.mockReset();
});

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

describe("a notification without a link", () => {
  it("is a button named by its text that marks it as read", () => {
    renderItem(gameStarted({ game: null }));

    fireEvent.click(screen.getByRole("button", { name: /Game Started.*A game has started/ }));

    expect(onMarkAsRead.mock.calls).toEqual([["notif-1"]]);
  });

  it("stays in place when it is read, so that the keyboard keeps its place, and does nothing more", () => {
    renderItem(gameStarted({ game: null, isRead: true }));
    const entry = screen.getByRole("button", { name: /A game has started/ });

    fireEvent.click(entry);

    expect(entry).toHaveAttribute("aria-disabled", "true");
    expect(onMarkAsRead).not.toHaveBeenCalled();
  });
});
