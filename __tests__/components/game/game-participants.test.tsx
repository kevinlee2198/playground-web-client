import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { pressOutsideDialog } from "../../helpers/press-outside";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/components/game/add-team-form", () => ({
  AddTeamForm: ({
    change: [, send],
    onSuccess,
    onCancel,
  }: Pick<Parameters<typeof AddTeamForm>[0], "change" | "onSuccess" | "onCancel">) => (
    <>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <button
        type="button"
        onClick={() =>
          send(
            (owner) => addTeamParticipant(owner, { requestId: "1", gameId: "1", name: "Reds" }),
            { worked: onSuccess, input: vi.fn() },
          )
        }
      >
        Save
      </button>
    </>
  ),
}));

vi.mock("@/app/[locale]/game/participant-actions", () => ({
  addTeamParticipant: vi.fn(),
  joinTeam: vi.fn(),
  leaveTeam: vi.fn(),
  removeTeamParticipant: vi.fn(),
}));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

const refresh = vi.fn();

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import {
  addTeamParticipant,
  joinTeam,
  leaveTeam,
  removeTeamParticipant,
} from "@/app/[locale]/game/participant-actions";
import type { AddTeamForm } from "@/components/game/add-team-form";
import { GameParticipants } from "@/components/game/game-participants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { toast } from "@/components/ui/toast";
import {
  mockIndividual,
  mockTeam,
  nothingAllowed,
  type MockTeam,
} from "../../../tests/fixtures/mock-data/games";

const myTeam = mockTeam({
  id: "7",
  name: "Hawks",
  roster: [
    {
      __typename: "User",
      id: "1",
      displayName: "Me",
      username: "me",
      profilePicture: null,
    },
  ],
});

const bob = {
  __typename: "User",
  id: "2",
  displayName: "Bob",
  username: "bob",
  profilePicture: null,
} as const;

const bobsTeam: MockTeam = { ...myTeam, roster: [bob], canJoin: true };

const emptyTeam: MockTeam = { ...myTeam, roster: [], canJoin: true };

const teamWithHidden: MockTeam = {
  ...myTeam,
  roster: [...myTeam.roster, { __typename: "HiddenUser" }],
};

function participants(
  answers: Partial<GameDetailFragment>,
  teams: MockTeam[] = [],
  gameStatus = "SCHEDULED",
) {
  const game = {
    id: "1",
    sportType: "BASEBALL",
    metadata: { __typename: "BaseballGameMetadata" },
    gameStatus,
    visibility: "PUBLIC",
    viewerInvitation: null,
    participants: { edges: teams.map((node) => ({ node })) },
    ...nothingAllowed,
    ...answers,
  } as unknown as GameDetailFragment;
  return <GameParticipants game={game} currentUserId="1" />;
}

function renderParticipants(...args: Parameters<typeof participants>) {
  return renderWithMessages(participants(...args));
}

describe("GameParticipants Add Team", () => {
  it('hides "Add Team" when canAddParticipants is false', () => {
    renderParticipants({ canAddParticipants: false });
    expect(screen.queryByText("Add Team")).toBeNull();
  });

  it('shows "Add Team" when canAddParticipants is true', () => {
    renderParticipants({ canAddParticipants: true });
    expect(screen.getByText("Add Team")).toBeTruthy();
  });

  it('hides "Add Team" once both sides are taken, although canAddParticipants stays true', () => {
    renderParticipants({ canAddParticipants: true }, [myTeam, { ...bobsTeam, id: "8" }]);
    expect(screen.queryByText("Add Team")).toBeNull();
  });
});

describe("GameParticipants Leave team", () => {
  it('hides "Leave team" when canLeave is false, for a viewer on the team', () => {
    renderParticipants({ canLeave: false }, [myTeam]);
    expect(screen.queryByRole("button", { name: "Leave Team" })).toBeNull();
  });

  it('shows "Leave team" when canLeave is true', () => {
    renderParticipants({ canLeave: true }, [myTeam]);
    expect(screen.getByRole("button", { name: "Leave Team" })).toBeTruthy();
  });
});

describe("GameParticipants Join team", () => {
  it("each team shows its own answer", async () => {
    vi.mocked(joinTeam).mockResolvedValue({ kind: "worked", data: {} } as never);
    renderParticipants({ canLeave: true }, [myTeam, { ...bobsTeam, id: "8" }]);

    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Leave Team",
      "Join Team",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Join Team" }));
    await waitFor(() =>
      expect(joinTeam).toHaveBeenCalledExactlyOnceWith("alice", {
        teamInstanceId: "8",
        userId: "1",
      }),
    );
  });
});

describe("GameParticipants of a singles game", () => {
  const singles = {
    sportType: "TENNIS",
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
  } as const;

  it.each([
    ["canJoin", "Join Game", bob],
    ["canLeave", "Leave Game", myTeam.roster[0]],
    ["canAddParticipants", "Remove member Bob", bob],
  ] as const)("%s shows %s and nothing else", (answer, name, participant) => {
    renderParticipants({
      ...singles,
      participants: { edges: [{ node: mockIndividual({ participant }) }] },
      [answer]: true,
    });

    expect(screen.getAllByRole("button")).toEqual([screen.getByRole("button", { name })]);
  });

  it.each([
    { canJoin: true, offered: ["Join Game"] },
    { canJoin: false, offered: [] },
  ])("offers $offered to a third person when canJoin is $canJoin", ({ canJoin, offered }) => {
    renderParticipants({
      ...singles,
      participants: {
        edges: [
          { node: mockIndividual({ id: "11", participant: bob }) },
          { node: mockIndividual({ id: "12", participant: { ...bob, id: "3" } }) },
        ],
      },
      canJoin,
    });

    expect(screen.queryAllByRole("button").map((button) => button.textContent)).toEqual(offered);
  });
});

describe("GameParticipants hidden team member", () => {
  it("shows a hidden team member as Hidden player, without a link, a You badge or a remove control", () => {
    renderParticipants({ canAddParticipants: true }, [teamWithHidden]);
    const hiddenName = screen.getByText("Hidden player");
    expect(hiddenName.closest("a")).toBeNull();
    expect(screen.getAllByText("You")).toHaveLength(1);
    expect(
      screen.getAllByRole("button", { name: "Remove member" }),
    ).toHaveLength(1);
    expect(
      hiddenName.parentElement?.querySelector(
        '[data-slot="avatar"][aria-hidden="true"]',
      ),
    ).not.toBeNull();
  });

  it("counts a hidden member in the team size", () => {
    renderParticipants({ canAddParticipants: true }, [teamWithHidden]);
    expect(screen.getByText("2 members")).toBeTruthy();
  });

  it("lists a team whose only members are hidden instead of showing the empty state", () => {
    renderParticipants({}, [{ ...myTeam, name: null, roster: [{ __typename: "HiddenUser" }] }]);
    expect(screen.getByText("Hidden player")).toBeTruthy();
    expect(screen.queryByText("This team is waiting for members")).toBeNull();
  });
});

describe("GameParticipants guests", () => {
  const gus = { __typename: "GuestParticipant", id: "1", displayName: "Gus" } as const;

  it("lists a team's guests after its members, without a link or a remove control, and counts them", () => {
    renderParticipants({ canAddParticipants: true }, [{ ...myTeam, guests: [gus] }]);

    const guestName = screen.getByText("Gus");
    expect(
      screen.getByRole("link", { name: "Me" }).compareDocumentPosition(guestName),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(guestName.closest("a")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Remove member" })).toHaveLength(1);
    expect(screen.getByText("2 members")).toBeInTheDocument();
  });

  it("lists a team of only guests instead of showing the empty state", () => {
    renderParticipants({}, [{ ...myTeam, roster: [], guests: [gus] }]);

    expect(screen.getByText("Gus")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.queryByText("This team is waiting for members")).toBeNull();
  });
});

describe("GameParticipants changes", () => {
  const all = { canLeave: true, canAddParticipants: true };
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const teamButtons = () =>
    screen.getAllByRole("button").filter((button) => button.textContent !== "Add Team");
  const failure = { title: "Something went wrong. Try again.", type: "error" };

  const questions = [
    {
      title: "Leave Team",
      ask: () => press("Leave Team"),
      confirm: "Leave Team",
      pending: "Leaving…",
      action: leaveTeam,
      input: { teamInstanceId: "7", userId: "1" },
      team: myTeam,
      noLongerOffered: [{ ...all, canLeave: false }, myTeam],
    },
    {
      title: "Remove Team",
      ask: () => {
        press("Team options");
        fireEvent.click(screen.getByRole("menuitem", { name: "Remove Team" }));
      },
      confirm: "Remove Team",
      pending: "Removing…",
      action: removeTeamParticipant,
      input: { id: "7" },
      team: bobsTeam,
      noLongerOffered: [{ ...all, canAddParticipants: false }, bobsTeam],
    },
    {
      title: "Remove member",
      ask: () => press("Remove member"),
      confirm: "Remove",
      pending: "Removing…",
      action: leaveTeam,
      input: { teamInstanceId: "7", userId: "2" },
      team: bobsTeam,
      noLongerOffered: [all, emptyTeam],
    },
  ] as const;

  function openQuestion({ team, ask, title }: Pick<(typeof questions)[number], "team" | "ask" | "title">) {
    const { rerender } = renderParticipants(all, [team], "IN_PROGRESS");
    const buttons = teamButtons();
    ask();
    const dialog = screen.getByRole("alertdialog", { name: title });
    return { rerender, buttons, dialog };
  }

  const isGone = (title: string) =>
    waitFor(() => expect(screen.queryByRole("alertdialog", { name: title })).toBeNull());

  it.each(questions)(
    "$title is sent once, cannot be closed meanwhile, and closes without a message when it worked",
    async (question) => {
      const answer = Promise.withResolvers<never>();
      vi.mocked(question.action).mockReturnValue(answer.promise);
      const { dialog, buttons } = openQuestion(question);

      fireEvent.click(within(dialog).getByRole("button", { name: question.confirm }));

      const pending = within(dialog).getByRole("button", { name: question.pending });
      expect(pending).toHaveAttribute("aria-disabled", "true");
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
      expect(buttons.length).toBeGreaterThan(1);
      buttons.forEach((button) => expect(button).toBeDisabled());
      fireEvent.click(pending);
      fireEvent.keyDown(pending, { key: "Escape" });
      expect(pending).toBeInTheDocument();
      expect(question.action).toHaveBeenCalledExactlyOnceWith("alice", question.input);

      await act(async () => answer.resolve({ kind: "worked", data: {} } as never));

      await isGone(question.title);
      expect(toast.add).not.toHaveBeenCalled();
    },
  );

  it.each(questions)("$title stays open after a failure, and can be closed then", async (question) => {
    vi.mocked(question.action).mockResolvedValue({ kind: "failed" });
    const { dialog } = openQuestion(question);
    const confirm = within(dialog).getByRole("button", { name: question.confirm });

    fireEvent.click(confirm);

    await waitFor(() => expect(toast.add).toHaveBeenCalledExactlyOnceWith(failure));
    await waitFor(() => expect(confirm).not.toHaveAttribute("aria-disabled", "true"));
    expect(dialog).toBeInTheDocument();

    fireEvent.keyDown(confirm, { key: "Escape" });
    await isGone(question.title);
  });

  it.each([
    ...questions,
    { ...questions[2], noLongerOffered: [{ ...all, canAddParticipants: false }, bobsTeam] as const },
  ])(
    "$title closes when it is no longer offered, and stays closed when it is offered again",
    async (question) => {
      const { rerender } = openQuestion(question);
      const [answers, team] = question.noLongerOffered;

      rerender(participants(answers, [team], "IN_PROGRESS"));
      await isGone(question.title);
      await waitFor(() => expect(document.activeElement).toHaveTextContent(/^Participants$/));

      rerender(participants(all, [question.team], "IN_PROGRESS"));
      expect(screen.queryByRole("alertdialog")).toBeNull();
    },
  );

  it.each([
    ["Join Team", emptyTeam, joinTeam],
    ["Leave Team", myTeam, leaveTeam],
  ] as const)(
    "%s is sent at once before the game starts, and disables every button of the team",
    async (name, team, action) => {
      const answer = Promise.withResolvers<never>();
      vi.mocked(action).mockReturnValue(answer.promise);
      renderParticipants(all, [team]);
      const buttons = teamButtons();

      fireEvent.click(screen.getAllByRole("button", { name })[0]);

      await waitFor(() => buttons.forEach((button) => expect(button).toBeDisabled()));
      await act(async () => answer.resolve({ kind: "worked", data: {} } as never));
      buttons.forEach((button) => expect(button).toBeEnabled());
      expect(action).toHaveBeenCalledExactlyOnceWith("alice", { teamInstanceId: "7", userId: "1" });
      expect(toast.add).not.toHaveBeenCalled();
    },
  );

  it("reads the page again when the viewer has joined another team meanwhile", async () => {
    vi.mocked(joinTeam).mockResolvedValue({
      kind: "refused",
      error: { __typename: "InputError", reference: "reference-1" },
    });
    renderParticipants(all, [bobsTeam]);

    press("Join Team");

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
  });

  it("keeps the add-team dialog open after a press outside, and closes it by Cancel", async () => {
    renderParticipants(all);
    press("Add Team");

    pressOutsideDialog();
    expect(screen.getByRole("dialog", { name: "Add Team" })).toBeInTheDocument();

    press("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the add-team dialog open while it is saving, and closes it when the last team was added", async () => {
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof addTeamParticipant>>>();
    vi.mocked(addTeamParticipant).mockReturnValue(answer.promise);
    const { rerender } = renderParticipants(all, [bobsTeam]);
    press("Add Team");
    press("Save");

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const isOpenWhileSaving = screen.queryByRole("button", { name: "Save" }) !== null;
    rerender(participants(all, [bobsTeam, { ...emptyTeam, id: "8" }]));
    await act(async () =>
      answer.resolve({ kind: "worked", data: { __typename: "AddGameParticipantResponse" } }),
    );

    expect(isOpenWhileSaving).toBe(true);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toHaveTextContent(/^Participants$/));
  });
});
