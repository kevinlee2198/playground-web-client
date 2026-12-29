import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/game-page/participant-actions", () => ({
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
} from "@/features/game-page/participant-actions";
import { IndividualParticipantList } from "@/features/game-page/individual-participant-list";
import { toast } from "@/components/ui/toast";
import {
  mockGuest,
  mockSingles,
  mockUserRef,
  nameless,
} from "../../../tests/fixtures/mock-data/games";

const bobsSide = mockSingles(mockUserRef("2", "Bob"), { id: "11" });
const mine = mockSingles(mockUserRef("1", "Me"), { id: "12" });
const emptySide = mockSingles(null, { id: "13" });
const namelessSide = mockSingles(nameless, { id: "14" });
const guestSide = mockSingles(mockGuest("Gus"), { id: "16" });

type Props = Parameters<typeof IndividualParticipantList>[0];

function renderList(overrides: Partial<Props> = {}) {
  const props: Props = {
    sides: [bobsSide],
    gameId: "1",
    currentUserId: "1",
    canJoin: false,
    canLeave: false,
    canManageParticipants: false,
    ...overrides,
  };
  return renderWithMessages(<IndividualParticipantList {...props} />);
}

beforeEach(() => {
  vi.mocked(removeIndividualParticipant).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RemoveGameParticipantResponse" },
  });
});

describe("IndividualParticipantList", () => {
  it("shows Join by the server's answer alone", () => {
    const { rerender } = renderList({ sides: [mine], canJoin: true });
    expect(screen.getByText("Join Game")).toBeTruthy();
    rerender(
      <IndividualParticipantList
        sides={[mine]}
        gameId="1"
        currentUserId="1"
        canJoin={false}
        canLeave={false}
        canManageParticipants={false}
      />,
    );
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  it("shows remove buttons only when canManageParticipants", () => {
    const { unmount } = renderList({ canManageParticipants: false });
    expect(screen.queryByLabelText(/Remove member/)).toBeNull();
    unmount();
    renderList({ canManageParticipants: true });
    expect(screen.getByLabelText("Remove member Bob")).toBeTruthy();
  });

  it("shows only Leave to someone already in", () => {
    renderList({ sides: [mine], canLeave: true });
    expect(screen.getAllByRole("button")).toEqual([
      screen.getByRole("button", { name: "Leave Game" }),
    ]);
  });

  it('hides "Leave game" when canLeave is false', () => {
    renderList({ sides: [mine], canLeave: false });
    expect(screen.queryByText("Leave Game")).toBeNull();
    expect(screen.queryByText("Join Game")).toBeNull();
  });

  describe.each([
    ["nobody in it", emptySide],
    ["somebody without a name", namelessSide],
  ])("a side with %s", (_who, side) => {
    it("is shown as Athlete, with a plain picture and no profile link", () => {
      const { container } = renderList({ sides: [bobsSide, side] });

      expect(screen.getByText("Athlete").closest("a")).toBeNull();
      expect(screen.getAllByRole("link")).toHaveLength(1);
      expect(
        container.querySelectorAll('[data-slot="avatar"][aria-hidden="true"] svg'),
      ).toHaveLength(1);
    });

    it("can be removed", async () => {
      renderList({ sides: [bobsSide, side], canManageParticipants: true });

      fireEvent.click(screen.getByLabelText("Remove member Athlete"));

      await waitFor(() =>
        expect(removeIndividualParticipant).toHaveBeenCalledExactlyOnceWith("alice", {
          id: side.id,
        }),
      );
    });

    it("is never the viewer's", () => {
      renderList({ sides: [side], canJoin: true, canLeave: true });

      expect(screen.queryByText("Leave Game")).toBeNull();
      expect(screen.getByText("Join Game")).toBeTruthy();
    });
  });

  it("lists a guest by name, without a profile link", () => {
    renderList({ sides: [guestSide] });
    expect(screen.getByText("Gus").closest("a")).toBeNull();
    expect(screen.queryByText(/no participants/i)).toBeNull();
  });

  it("tells the remove buttons of two sides without a name apart by position and removes the one chosen", async () => {
    renderList({
      sides: [guestSide, namelessSide, { ...namelessSide, id: "15" }],
      canManageParticipants: true,
    });

    expect(
      screen.getAllByRole("button", { name: /^Remove member/ }).map((b) => b.getAttribute("aria-label")),
    ).toEqual([
      "Remove member Gus",
      "Remove member Athlete (2 of 3)",
      "Remove member Athlete (3 of 3)",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Remove member Athlete (3 of 3)" }));
    await waitFor(() => expect(removeIndividualParticipant).toHaveBeenCalledExactlyOnceWith("alice", { id: "15" }));
  });

  const joining = { gameId: "1", userId: "1" };

  it.each([
    ["Join Game", addIndividualParticipant, joining, { canJoin: true }],
    [
      "Leave Game",
      removeIndividualParticipant,
      { id: "12" },
      { sides: [bobsSide, mine], canLeave: true },
    ],
    ["Remove member Bob", removeIndividualParticipant, { id: "11" }, { canJoin: true }],
  ])(
    "%s sends its own change and disables every button until it is answered, without a message",
    async (name, action, input, props) => {
      const answer = Promise.withResolvers<never>();
      vi.mocked(action).mockReturnValue(answer.promise);
      renderList({ ...props, canManageParticipants: true });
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
