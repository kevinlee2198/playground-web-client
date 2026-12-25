import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    if (key === "game.participants.removeMemberAt") {
      return `Remove member ${values?.name} (${values?.position} of ${values?.count})`;
    }
    const map: Record<string, string> = {
      "game.participants.joinGame": "Join Game",
      "game.participants.leaveGame": "Leave Game",
      "game.participants.removeMember": "Remove member",
      "game.participants.noParticipants": "No participants",
      "game.participants.formerPlayer": "Former player",
      "game.participants.hiddenPlayer": "Hidden player",
    };
    return map[key] ?? key;
  },
}));

vi.mock("@/app/[locale]/game/participant-actions", () => ({
  addIndividualParticipant: vi.fn(),
  removeIndividualParticipant: vi.fn(),
}));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import {
  addIndividualParticipant,
  removeIndividualParticipant,
} from "@/app/[locale]/game/participant-actions";
import { IndividualParticipantList } from "@/components/game/individual-participant-list";
import { toast } from "@/components/ui/toast";
import type { GameParticipantFragment } from "@/graphql/game.generated";

const otherParticipant = {
  __typename: "IndividualParticipant",
  id: "11",
  participant: {
    __typename: "User",
    id: "2",
    username: "bob",
    displayName: "Bob",
    avatarUrl: null,
  },
} as unknown as GameParticipantFragment;

const mine = {
  ...otherParticipant,
  id: "12",
  participant: {
    ...(otherParticipant as never as { participant: object }).participant,
    id: "1",
  },
} as unknown as GameParticipantFragment;

const formerPlayerSide: GameParticipantFragment = {
  __typename: "IndividualParticipant",
  id: "13",
  participant: null,
  metadata: null,
};

const hiddenSide: GameParticipantFragment = {
  __typename: "IndividualParticipant",
  id: "14",
  participant: { __typename: "HiddenUser" },
  metadata: null,
};

const guestSide: GameParticipantFragment = {
  __typename: "IndividualParticipant",
  id: "16",
  participant: { __typename: "GuestParticipant", id: "guest-1", displayName: "Gus" },
  metadata: null,
};

type Props = Parameters<typeof IndividualParticipantList>[0];

function renderList(overrides: Partial<Props> = {}) {
  const props: Props = {
    participants: [otherParticipant],
    gameId: "1",
    currentUserId: "1",
    atParticipantLimit: false,
    canJoin: false,
    canLeave: false,
    canManageParticipants: false,
    ...overrides,
  };
  return render(<IndividualParticipantList {...props} />);
}

beforeEach(() => {
  vi.mocked(removeIndividualParticipant).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RemoveGameParticipantResponse" },
  });
});

describe("IndividualParticipantList", () => {
  it("shows Join only when canJoin", () => {
    const { rerender } = renderList({ canJoin: true });
    expect(screen.getByText("Join Game")).toBeTruthy();
    rerender(
      <IndividualParticipantList
        participants={[otherParticipant]}
        gameId="1"
        currentUserId="1"
        atParticipantLimit={false}
        canJoin={false}
        canLeave={false}
        canManageParticipants={false}
      />,
    );
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it("hides Join at the participant limit even when canJoin", () => {
    renderList({ canJoin: true, atParticipantLimit: true });
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it("shows remove buttons only when canManageParticipants", () => {
    const { unmount } = renderList({ canManageParticipants: false });
    expect(screen.queryByLabelText(/Remove member/)).toBeNull();
    unmount();
    renderList({ canManageParticipants: true });
    expect(screen.getByLabelText("Remove member Bob")).toBeTruthy();
  });

  it("a PUBLIC game no longer implies Join", () => {
    renderList({ canJoin: false });
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it("hides Join when the cancelled-game flags arrive", () => {
    const base = {
      participants: [otherParticipant],
      gameId: "1",
      currentUserId: "1",
      atParticipantLimit: false,
      canLeave: false,
      canManageParticipants: false,
    };
    const { rerender } = render(
      <IndividualParticipantList {...base} canJoin />,
    );
    expect(screen.getByText("Join Game")).toBeTruthy();
    rerender(<IndividualParticipantList {...base} canJoin={false} />);
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it("shows Leave for the current participant when canLeave is true, regardless of the other flags", () => {
    renderList({ participants: [mine], canLeave: true });
    expect(screen.getByText("Leave Game")).toBeTruthy();
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it('hides "Leave game" when canLeave is false', () => {
    renderList({ participants: [mine], canLeave: false });
    expect(screen.queryByText("Leave Game")).toBeNull();
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it("shows a side with no participant as a former player, without a profile link", () => {
    renderList({ participants: [otherParticipant, formerPlayerSide] });
    const label = screen.getByText("Former player");
    expect(label.closest("a")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("names the former player in the remove button label", () => {
    renderList({
      participants: [otherParticipant, formerPlayerSide],
      canManageParticipants: true,
    });
    expect(screen.getByLabelText("Remove member Former player")).toBeTruthy();
  });

  it("never treats a former-player side as the viewer", () => {
    renderList({
      participants: [formerPlayerSide],
      canJoin: true,
      canLeave: true,
    });
    expect(screen.queryByText("Leave Game")).toBeNull();
    expect(screen.getByText("Join Game")).toBeTruthy();
  });

  it("shows a hidden side as Hidden player, with a decorative avatar and no profile link", () => {
    const { container } = renderList({
      participants: [otherParticipant, formerPlayerSide, hiddenSide],
    });
    expect(screen.getByText("Hidden player").closest("a")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(
      container.querySelectorAll('[data-slot="avatar"][aria-hidden="true"] svg'),
    ).toHaveLength(1);
  });

  it("names the hidden player in the remove button label and removes that side", async () => {
    renderList({
      participants: [otherParticipant, hiddenSide],
      canManageParticipants: true,
    });
    fireEvent.click(screen.getByLabelText("Remove member Hidden player"));
    await waitFor(() =>
      expect(removeIndividualParticipant).toHaveBeenCalledExactlyOnceWith("alice", { id: "14" }),
    );
  });

  it("never treats a hidden side as the viewer", () => {
    renderList({
      participants: [hiddenSide],
      canJoin: true,
      canLeave: true,
    });
    expect(screen.queryByText("Leave Game")).toBeNull();
    expect(screen.getByText("Join Game")).toBeTruthy();
  });

  it("lists a guest by name, without a profile link", () => {
    renderList({ participants: [guestSide] });
    expect(screen.getByText("Gus").closest("a")).toBeNull();
    expect(screen.queryByText("No participants")).toBeNull();
  });

  it("tells two hidden sides' remove buttons apart by position and removes the one chosen", async () => {
    renderList({
      participants: [guestSide, hiddenSide, { ...hiddenSide, id: "15" }],
      canManageParticipants: true,
    });

    expect(
      screen.getAllByRole("button", { name: /^Remove member/ }).map((b) => b.getAttribute("aria-label")),
    ).toEqual([
      "Remove member Gus",
      "Remove member Hidden player (2 of 3)",
      "Remove member Hidden player (3 of 3)",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Remove member Hidden player (3 of 3)" }));
    await waitFor(() => expect(removeIndividualParticipant).toHaveBeenCalledExactlyOnceWith("alice", { id: "15" }));
  });

  const joining = { gameId: "1", userId: "1" };

  it.each([
    ["Join Game", addIndividualParticipant, joining, [otherParticipant]],
    ["Leave Game", removeIndividualParticipant, { id: "12" }, [otherParticipant, mine]],
    ["Remove member Bob", removeIndividualParticipant, { id: "11" }, [otherParticipant]],
  ])(
    "%s sends its own change and disables every button until it is answered, without a message",
    async (name, action, input, participants) => {
      const answer = Promise.withResolvers<never>();
      vi.mocked(action).mockReturnValue(answer.promise);
      renderList({ participants, canJoin: true, canLeave: true, canManageParticipants: true });
      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBeGreaterThan(1);

      fireEvent.click(screen.getByRole("button", { name }));

      await waitFor(() => buttons.forEach((button) => expect(button).toBeDisabled()));
      await act(async () => answer.resolve({ kind: "worked", data: {} } as never));
      buttons.forEach((button) => expect(button).toBeEnabled());
      expect(action).toHaveBeenCalledExactlyOnceWith("alice", input);
      expect(toast.add).not.toHaveBeenCalled();
    },
  );
});
