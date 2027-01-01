import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/game-page/participant-actions", () => ({
  addAthlete: vi.fn(),
  removeAthletes: vi.fn(),
  removeSide: vi.fn(),
}));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { addAthlete, removeAthletes, removeSide } from "@/features/game-page/participant-actions";
import { SinglesList } from "@/features/game-page/singles-list";
import { toast } from "@/components/ui/toast";
import {
  MADE_UP_TOKEN,
  mockGame,
  mockGuest,
  mockSingles,
  mockUserRef,
  nameless,
  setsScore,
} from "../../../tests/fixtures/mock-data/games";

const bobsSide = mockSingles(mockUserRef("2", "Bob"), { id: "11" });
const mine = mockSingles(mockUserRef("1", "Me"), { id: "12" });
const emptySide = mockSingles(null, { id: "13" });
const namelessSide = mockSingles(nameless, { id: "14" });
const guestSide = mockSingles(mockGuest("Gus"), { id: "16" });

type Props = Parameters<typeof SinglesList>[0];

function renderList(overrides: Partial<Props> = {}) {
  const props: Props = {
    game: mockGame({ id: "1", shareToken: MADE_UP_TOKEN }),
    sides: [bobsSide],
    currentUserId: "1",
    isComing: false,
    canJoin: false,
    canLeave: false,
    canManageParticipants: false,
    isLogged: false,
    hasNumbers: () => false,
    ...overrides,
  };
  return renderWithMessages(<SinglesList {...props} />);
}

beforeEach(() => {
  vi.mocked(removeSide).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RemoveSideResponse" },
  });
});

describe("SinglesList", () => {
  it("shows Join by the server's answer alone", () => {
    const { rerender } = renderList({ sides: [mine], canJoin: true });
    expect(screen.getByText("Join Game")).toBeTruthy();
    rerender(
      <SinglesList
        game={mockGame({ id: "1" })}
        sides={[mine]}
        currentUserId="1"
        isComing={false}
        canJoin={false}
        canLeave={false}
        canManageParticipants={false}
        isLogged={false}
        hasNumbers={() => false}
      />,
    );
    expect(screen.queryByText("Join Game")).toBeNull();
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
        expect(removeSide).toHaveBeenCalledExactlyOnceWith("alice", { id: side.id }),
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
    await waitFor(() => expect(removeSide).toHaveBeenCalledExactlyOnceWith("alice", { id: "15" }));
  });

  it("offers the organizer of a logged game only Leave Game for their own side", () => {
    renderList({
      sides: [bobsSide, mine],
      canLeave: true,
      canManageParticipants: true,
      isLogged: true,
    });

    expect(screen.getByRole("button", { name: "Leave Game" })).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /^Remove member/ }).map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Remove member Bob"]);
  });

  describe("a side with numbers", () => {
    const score = setsScore(2, []);
    const mineWithScore = { ...mine, score };
    const bobsWithScore = { ...bobsSide, score };
    const ask = (name: string, props: Partial<Props>) => {
      renderList({
        canLeave: true,
        canManageParticipants: true,
        hasNumbers: (athletes) => athletes.length > 0,
        ...props,
      });
      fireEvent.click(screen.getByRole("button", { name }));
      return screen.getByRole("alertdialog");
    };

    it.each([
      ["with its score", mineWithScore, false, "The stats and the score recorded for you in this game will be deleted."],
      ["without a score", mine, false, "The stats recorded for you in this game will be deleted."],
      ["whose score stays, in a logged game", mineWithScore, true, "The stats recorded for you in this game will be deleted. Only you can add yourself to this game again."],
    ])("asks before somebody leaves: %s", async (_what, side, isLogged, text) => {
      const answer = Promise.withResolvers<never>();
      vi.mocked(removeAthletes).mockReturnValue(answer.promise);
      const dialog = ask("Leave Game", { sides: [side], isLogged });

      expect(dialog).toHaveAccessibleName("Leave Game");
      expect(dialog).toHaveAccessibleDescription(text);
      expect(removeAthletes).not.toHaveBeenCalled();

      fireEvent.click(within(dialog).getByRole("button", { name: "Leave Game" }));

      expect(await within(dialog).findByRole("button", { name: "Leaving…" })).toBeInTheDocument();
      await act(async () => answer.resolve({ kind: "worked", data: {} } as never));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(removeAthletes).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        athleteIds: [mine.athletes[0].id],
      });
    });

    it.each([
      ["with its score", bobsWithScore, "The stats and the score of Bob in this game will be deleted."],
      ["without a score", bobsSide, "The stats of Bob in this game will be deleted."],
    ])("asks before it is removed: %s", async (_what, side, text) => {
      const dialog = ask("Remove member Bob", { sides: [side, mine] });

      expect(dialog).toHaveAccessibleName("Remove member");
      expect(dialog).toHaveAccessibleDescription(text);

      fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(removeSide).toHaveBeenCalledExactlyOnceWith("alice", { id: side.id });
    });

    it.each<[string, string, Partial<Props>]>([
      ["somebody else has removed the side", "Remove member Bob", { sides: [mine] }],
      ["the organizer's rights are gone", "Remove member Bob", { canManageParticipants: false }],
      ["leaving is not offered any more", "Leave Game", { canLeave: false }],
    ])("no longer asks when %s, also when it is offered again", async (_when, name, change) => {
      const props: Props = {
        game: mockGame({ id: "1" }),
        sides: [bobsSide, mine],
        currentUserId: "1",
        isComing: false,
        canJoin: false,
        canLeave: true,
        canManageParticipants: true,
        isLogged: false,
        hasNumbers: () => true,
      };
      const { rerender } = renderWithMessages(<SinglesList {...props} />);
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();

      rerender(<SinglesList {...props} {...change} />);
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

      rerender(<SinglesList {...props} />);
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });

  const joining = {
    requestId: expect.any(String),
    gameId: "1",
    athlete: { userId: "1" },
    token: MADE_UP_TOKEN,
  };

  it.each([
    ["Join Game", addAthlete, joining, { canJoin: true }],
    [
      "Leave Game",
      removeAthletes,
      { gameId: "1", athleteIds: [mine.athletes[0].id] },
      { sides: [bobsSide, mine], canLeave: true },
    ],
    ["Remove member Me", removeSide, { id: "12" }, { sides: [bobsSide, mine], canLeave: true }],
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
