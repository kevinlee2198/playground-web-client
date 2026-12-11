import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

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
import { SportType } from "@/lib/constants";
import type { AddedToGameNotification } from "@/lib/types/notification";

function renderItem(overrides: Partial<AddedToGameNotification> = {}) {
  const notification: AddedToGameNotification = {
    __typename: "AddedToGameNotification",
    id: "notif-1",
    isRead: false,
    createdDate: new Date().toISOString(),
    addedToGame: { id: 42, sportType: SportType.TENNIS },
    addedBy: { id: 7, username: "alice", displayName: "Alice" },
    ...overrides,
  };
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NotificationItem notification={notification} onMarkAsRead={vi.fn()} />
    </NextIntlClientProvider>,
  );
}

describe("AddedToGameNotification", () => {
  it("names who added you and the sport, linking to the game", () => {
    renderItem();

    expect(screen.getByText("Added to Game")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent("Alice added you to a Tennis game");
    expect(screen.getByText("Alice").tagName).toBe("STRONG");
  });

  it("says Someone when the account that added you was deleted, still linking to the game", () => {
    renderItem({ addedBy: null });

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/42");
    expect(link).toHaveTextContent("Someone added you to a Tennis game");
  });

  it("renders the sentence without a link when the game is gone", () => {
    renderItem({ addedToGame: null });

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Added to Game")).toBeInTheDocument();
    expect(screen.getByText(/added you to a game/)).toHaveTextContent(
      "Alice added you to a game",
    );
  });

  it("renders Someone without a link when both the game and the account are gone", () => {
    renderItem({ addedToGame: null, addedBy: null });

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Someone added you to a game")).toBeInTheDocument();
  });
});
