import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { pressOutsideDialog } from "../../helpers/press-outside";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/game-page/add-team-form", () => ({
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
            (owner) => addSide(owner, { requestId: "1", gameId: "1", name: "Reds" }),
            { worked: onSuccess, input: vi.fn() },
          )
        }
      >
        Save
      </button>
    </>
  ),
}));

vi.mock("@/features/game-page/participant-actions", () => ({
  addAthlete: vi.fn(),
  addSide: vi.fn(),
  moveAthlete: vi.fn(),
  removeAthletes: vi.fn(),
  removeSide: vi.fn(),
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
  addAthlete,
  addSide,
  moveAthlete,
  removeAthletes,
  removeSide,
} from "@/features/game-page/participant-actions";
import type { AddTeamForm } from "@/features/game-page/add-team-form";
import { GameParticipants } from "@/features/game-page/game-participants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { toast } from "@/components/ui/toast";
import {
  MADE_UP_TOKEN,
  mockAnswers,
  mockAthletes,
  mockGuest,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  nothingAllowed,
  type MockPerson,
  type MockSide,
} from "../../../tests/fixtures/mock-data/games";

import type { GameStatsSnapshot } from "@/features/stats/categories";
import { StatsStoreProvider } from "@/features/stats/stats-grid/use-stats-store";
import { mockBaseballPitchingStatsRow } from "../../../tests/fixtures/mock-data/game-stats";
import { storeOf } from "../../helpers/sortable-stats-grid";

const me = mockUserRef("1", "Me");

const bob = mockUserRef("2", "Bob");

const teamOf = (...people: MockPerson[]) =>
  mockTeam({ id: "7", name: "Hawks", athletes: mockAthletes(...people) });

const myTeam = teamOf(me);

const bobsTeam: MockSide = { ...teamOf(bob), canJoin: true };

const emptyTeam: MockSide = { ...teamOf(), canJoin: true };

const teamWithNameless = teamOf(me, nameless);

const numbersOf = (...athleteIds: string[]): GameStatsSnapshot => ({
  BASEBALL_PITCHING: athleteIds.map((id) =>
    mockBaseballPitchingStatsRow({ id: `row-${id}`, athlete: { id }, strikeouts: 3 }),
  ),
});

function participants(
  answers: Partial<GameDetailFragment>,
  teams: MockSide[] = [],
  stats: GameStatsSnapshot = {},
  isComing = false,
) {
  const game = {
    id: "1",
    sportType: "BASEBALL",
    metadata: { __typename: "BaseballGameMetadata" },
    gameStatus: "SCHEDULED",
    recording: null,
    visibility: "PUBLIC",
    participationType: "TEAM",
    kind: null,
    group: null,
    places: null,
    viewerAthlete: null,
    answers: mockAnswers(),
    sides: teams,
    ...nothingAllowed,
    ...answers,
  } as unknown as GameDetailFragment;
  return (
    <StatsStoreProvider value={storeOf(stats)}>
      <GameParticipants game={game} currentUserId="1" isComing={isComing} />
    </StatsStoreProvider>
  );
}

function renderParticipants(...args: Parameters<typeof participants>) {
  return renderWithMessages(participants(...args));
}

describe("GameParticipants Add Team", () => {
  it('shows "Add Team" when canAddTeam is true', () => {
    renderParticipants({ canAddTeam: true });
    expect(screen.getByText("Add Team")).toBeTruthy();
  });

  it('hides "Add Team" when canAddTeam is false, although canAddParticipants is true', () => {
    renderParticipants({ canAddParticipants: true, canAddTeam: false }, [myTeam]);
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
  it.each([
    {
      who: "somebody on another team",
      teams: [myTeam, { ...bobsTeam, id: "8" }],
      offered: ["Leave Team", "Join Team"],
      action: moveAthlete,
      input: { athleteId: "athlete-1", sideId: "8", token: MADE_UP_TOKEN },
    },
    {
      who: "somebody on no team",
      teams: [teamOf(mockUserRef("3", "Cat")), { ...bobsTeam, id: "8" }],
      offered: ["Join Team"],
      action: addAthlete,
      input: {
        requestId: expect.any(String),
        gameId: "1",
        sideId: "8",
        athlete: { userId: "1" },
        token: MADE_UP_TOKEN,
      },
    },
  ])("each team shows its own answer to $who, and joining sends the game's link too", async ({ teams, offered, action, input }) => {
    vi.mocked(action).mockResolvedValue({ kind: "worked", data: {} } as never);
    renderParticipants({ canLeave: true, shareToken: MADE_UP_TOKEN }, teams);

    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(offered);

    fireEvent.click(screen.getByRole("button", { name: "Join Team" }));
    await waitFor(() => expect(action).toHaveBeenCalledExactlyOnceWith("alice", input));
    const [otherAction] = [addAthlete, moveAthlete].filter((each) => each !== action);
    expect(otherAction).not.toHaveBeenCalled();
  });

  it("keeps the request id for a retry, and makes a new one for the next time", async () => {
    vi.mocked(addAthlete)
      .mockResolvedValue({ kind: "worked", data: {} } as never)
      .mockResolvedValueOnce({ kind: "failed" });
    renderParticipants({}, [bobsTeam]);
    const join = screen.getByRole("button", { name: "Join Team" });

    for (const times of [1, 2, 3]) {
      fireEvent.click(join);
      await waitFor(() => expect(addAthlete).toHaveBeenCalledTimes(times));
      await waitFor(() => expect(join).toBeEnabled());
    }

    const [first, retry, next] = vi
      .mocked(addAthlete)
      .mock.calls.map(([, input]) => input.requestId);
    expect(retry).toBe(first);
    expect(next).not.toBe(first);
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
    participationType: "INDIVIDUAL",
  } as const;

  it.each([
    ["canJoin", "Join Game", bob],
    ["canLeave", "Leave Game", me],
    ["canAddParticipants", "Remove member Bob", bob],
  ] as const)("%s shows %s and nothing else", (answer, name, person) => {
    renderParticipants({
      ...singles,
      sides: [mockSingles(person)],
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
      sides: [
        mockSingles(bob, { id: "11" }),
        mockSingles(mockUserRef("3", "Cat"), { id: "12" }),
      ],
      canJoin,
    });

    expect(screen.queryAllByRole("button").map((button) => button.textContent)).toEqual(offered);
  });
});

describe("GameParticipants team member without a name", () => {
  it("shows them as Athlete, without a link or a You badge", () => {
    renderParticipants({}, [teamWithNameless]);
    const hiddenName = screen.getByText("Athlete");
    expect(hiddenName.closest("a")).toBeNull();
    expect(screen.getAllByText("You")).toHaveLength(1);
    expect(
      hiddenName.parentElement?.querySelector(
        '[data-slot="avatar"][aria-hidden="true"]',
      ),
    ).not.toBeNull();
  });

  it("counts them in the team size", () => {
    renderParticipants({ canAddParticipants: true }, [teamWithNameless]);
    expect(screen.getByText("2 members")).toBeTruthy();
  });

  it("lists a team of only them instead of showing the empty state", () => {
    renderParticipants({}, [{ ...teamOf(nameless), name: null }]);
    expect(screen.getByText("Athlete")).toBeTruthy();
    expect(screen.queryByText("This team is waiting for members")).toBeNull();
  });
});

describe("GameParticipants guests", () => {
  const gus = mockGuest("Gus");

  it("lists a team's guests in the server's order, without a link, and counts them", () => {
    renderParticipants({}, [teamOf(me, gus)]);

    const guestName = screen.getByText("Gus");
    expect(
      screen.getByRole("link", { name: "Me" }).compareDocumentPosition(guestName),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(guestName.closest("a")).toBeNull();
    expect(screen.getByText("2 members")).toBeInTheDocument();
  });

  it("lists a team of only guests instead of showing the empty state", () => {
    renderParticipants({}, [teamOf(gus)]);

    expect(screen.getByText("Gus")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.queryByText("This team is waiting for members")).toBeNull();
  });
});

describe("GameParticipants removing a member", () => {
  const removeButtons = () => screen.queryAllByRole("button", { name: /^Remove member/ });

  async function confirmRemoving(name: string, question: string) {
    vi.mocked(removeAthletes).mockResolvedValue({ kind: "worked", data: {} } as never);
    fireEvent.click(screen.getByRole("button", { name }));
    const dialog = screen.getByRole("alertdialog", { name: "Remove member" });
    expect(dialog).toHaveTextContent(question);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  }

  it.each([
    ["a guest", mockGuest("Gus"), "Gus"],
    ["a person without a name", nameless, "Athlete"],
  ])("offers it for %s only when the server allows it", async (_who, person, name) => {
    const team = teamOf(me, person);
    const { rerender } = renderParticipants({ canAddParticipants: false }, [team]);
    expect(removeButtons()).toEqual([]);

    rerender(participants({ canAddParticipants: true }, [team]));
    await confirmRemoving(
      `Remove member ${name}`,
      `Are you sure you want to remove ${name} from this team?`,
    );

    expect(removeAthletes).toHaveBeenCalledExactlyOnceWith("alice", {
      gameId: "1",
      athleteIds: [team.athletes[1].id],
    });
  });

  it("tells two people without a name apart by their position, and removes the one chosen", async () => {
    const team = teamOf(me, nameless, nameless);
    renderParticipants({ canAddParticipants: true }, [team]);

    expect(removeButtons().map((button) => button.getAttribute("aria-label"))).toEqual([
      "Remove member Me",
      "Remove member Athlete (2 of 3)",
      "Remove member Athlete (3 of 3)",
    ]);

    await confirmRemoving("Remove member Athlete (3 of 3)", "remove Athlete from this team?");
    expect(removeAthletes).toHaveBeenCalledExactlyOnceWith("alice", {
      gameId: "1",
      athleteIds: [team.athletes[2].id],
    });
  });
});

describe("GameParticipants question about numbers", () => {
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const question = () => screen.getByRole("alertdialog");
  const mayAll = { canLeave: true, canAddParticipants: true };
  const removeTeam = () => {
    press("Team options");
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove Team" }));
  };
  const failed: GameStatsSnapshot = { BASEBALL_FIELDING: null };

  it.each([
    ["they have numbers", numbersOf("athlete-1")],
    ["a category could not be read", failed],
  ])("is asked before leaving when %s", (_when, stats) => {
    renderParticipants(mayAll, [teamOf(me, bob)], stats);

    press("Leave Team");

    expect(question()).toHaveTextContent(
      "The stats recorded for you in this game will be deleted.",
    );
    expect(removeAthletes).not.toHaveBeenCalled();
  });

  it.each([
    ["only somebody else has numbers", numbersOf("athlete-2")],
    [
      "all their numbers were cleared",
      { BASEBALL_PITCHING: [mockBaseballPitchingStatsRow({ athlete: { id: "athlete-1" } })] },
    ],
  ])("is not asked before leaving when %s", async (_when, stats) => {
    vi.mocked(removeAthletes).mockResolvedValue({ kind: "worked", data: {} } as never);
    renderParticipants(mayAll, [teamOf(me, bob)], stats);

    press("Leave Team");

    await waitFor(() => expect(removeAthletes).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it.each([
    [numbersOf("athlete-2"), true],
    [failed, true],
    [numbersOf("athlete-1"), false],
  ])("about somebody else names their numbers only when they have some: %#", (stats, isSaid) => {
    renderParticipants(mayAll, [teamOf(me, bob)], stats);

    press("Remove member Bob");

    const text = question().textContent!;
    expect(text).toContain("remove Bob from this team?");
    expect(text.includes("The stats of Bob in this game will be deleted.")).toBe(isSaid);
  });

  it.each([
    ["one of its members has some", teamOf(me, bob), numbersOf("athlete-2"), true],
    ["a category could not be read", teamOf(me, bob), failed, true],
    ["only another team has some", teamOf(me), numbersOf("athlete-2"), false],
    ["nobody is on it", teamOf(), failed, false],
  ])("about a whole team names their numbers when it should: %s", (_when, team, stats, isSaid) => {
    renderParticipants(mayAll, [team], stats);

    removeTeam();

    const text = question().textContent!;
    expect(text).toContain("remove Hawks?");
    expect(text.includes("The stats of its members in this game will be deleted.")).toBe(isSaid);
  });

  describe("in a game that was added after it was played", () => {
    const recording = { recordedBy: null };
    const FINAL = "This is final: neither you nor the organizer can add you again.";

    it.each<[string, Partial<GameDetailFragment>, MockSide, string]>([
      ["a team", {}, myTeam, "Leave Team"],
      ["singles", { participationType: "INDIVIDUAL" }, mockSingles(me, { id: "7" }), "Leave Game"],
    ])("is also asked without numbers, and says that leaving is final: %s", (_what, game, side, leave) => {
      renderParticipants({ recording, canLeave: true, ...game }, [side]);

      press(leave);

      expect(question()).toHaveAccessibleDescription(FINAL);
      expect(removeAthletes).not.toHaveBeenCalled();
    });

    it("names the numbers too when there are some", () => {
      renderParticipants({ recording, canLeave: true }, [myTeam], numbersOf("athlete-1"));

      press("Leave Team");

      expect(question()).toHaveAccessibleDescription(
        `The stats recorded for you in this game will be deleted. ${FINAL}`,
      );
    });

    it("tells whoever runs the game that they can come back", () => {
      renderParticipants({ recording, ...mayAll }, [myTeam]);

      press("Leave Team");

      expect(question()).toHaveAccessibleDescription(
        "Only you can add yourself to this game again.",
      );
    });
  });

  it("is asked in singles too", () => {
    renderParticipants(
      { participationType: "INDIVIDUAL", canLeave: true },
      [mockSingles(me, { id: "7" })],
      numbersOf("athlete-1"),
    );

    press("Leave Game");

    expect(question()).toHaveTextContent(
      "The stats recorded for you in this game will be deleted.",
    );
  });
});

describe("GameParticipants moving a member", () => {
  const blues = mockTeam({ id: "8", name: "Blues", athletes: mockAthletes(me) });
  const greens = mockTeam({ id: "9", name: "Greens" });
  const runsTheGame = { canAddParticipants: true, canManageSides: true };
  const openMenu = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const offered = () => screen.getAllByRole("menuitem").map((item) => item.textContent);
  const moveBob = () => {
    openMenu("Options for Bob");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to the other team" }));
  };

  it.each([
    { teams: [bobsTeam, blues], items: ["Move to the other team", "Remove"] },
    { teams: [bobsTeam, blues, greens], items: ["Move to Blues", "Move to Greens", "Remove"] },
  ])("offers $items in a game with $teams.length teams", ({ teams, items }) => {
    renderParticipants(runsTheGame, teams);

    openMenu("Options for Bob");

    expect(screen.getByRole("menu", { name: "Options for Bob" })).toBeInTheDocument();
    expect(offered()).toEqual(items);
  });

  it("offers a member who plays to move somebody, and neither to take them off nor to remove a team", () => {
    renderParticipants({ canManageSides: true }, [teamOf(bob), blues]);

    expect(screen.getAllByRole("button").map(({ ariaLabel }) => ariaLabel)).toEqual([
      "Options for Bob",
      "Options for Me",
    ]);
    openMenu("Options for Bob");
    expect(offered()).toEqual(["Move to the other team"]);
  });

  it.each([
    { game: "a game with one team", answers: { canManageSides: true }, sides: [bobsTeam] },
    {
      game: "a singles game",
      answers: { participationType: "INDIVIDUAL" as const },
      sides: [mockSingles(bob, { id: "7" }), mockSingles(me, { id: "8" })],
    },
  ])("only removes in $game", ({ answers, sides }) => {
    renderParticipants({ canAddParticipants: true, ...answers }, sides);

    expect(screen.getByRole("button", { name: "Remove member Bob" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Options for/ })).toBeNull();
  });

  it("offers nothing when the server does not allow it", () => {
    renderParticipants({ canAddParticipants: false, canManageSides: false }, [teamOf(bob), blues]);

    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("tells two people without a name apart by their position", () => {
    renderParticipants(runsTheGame, [teamOf(bob, nameless, nameless), blues]);

    const names = screen
      .getAllByRole("button", { name: /^Options for/ })
      .map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual([
      "Options for Bob",
      "Options for Athlete (2 of 3)",
      "Options for Athlete (3 of 3)",
      "Options for Me",
    ]);
  });

  it("sends the athlete and the team, and takes the focus to the title of the list", async () => {
    vi.mocked(moveAthlete).mockResolvedValue({ kind: "worked", data: {} } as never);
    renderParticipants(runsTheGame, [bobsTeam, blues]);

    moveBob();

    await waitFor(() => expect(document.activeElement).toHaveTextContent(/^Participants$/));
    expect(moveAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
      athleteId: "athlete-2",
      sideId: "8",
    });
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("says that a refused move is no longer possible", async () => {
    vi.mocked(moveAthlete).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    renderParticipants(runsTheGame, [bobsTeam, blues]);

    moveBob();

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "That's no longer possible. This page now shows the latest.",
        type: "error",
      }),
    );
  });

  it("asks before it removes", () => {
    renderParticipants(runsTheGame, [bobsTeam, blues]);

    openMenu("Options for Bob");
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));

    expect(screen.getByRole("alertdialog", { name: "Remove member" })).toHaveTextContent(
      "Are you sure you want to remove Bob from this team?",
    );
    expect(removeAthletes).not.toHaveBeenCalled();
  });
});

describe("GameParticipants changes", () => {
  const all = { canLeave: true, canAddParticipants: true, canAddTeam: true };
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
      action: removeAthletes,
      input: { gameId: "1", athleteIds: ["athlete-1"] },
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
      action: removeSide,
      input: { id: "7" },
      team: bobsTeam,
      noLongerOffered: [{ ...all, canAddParticipants: false }, bobsTeam],
    },
    {
      title: "Remove member",
      ask: () => press("Remove member Bob"),
      confirm: "Remove",
      pending: "Removing…",
      action: removeAthletes,
      input: { gameId: "1", athleteIds: ["athlete-2"] },
      team: bobsTeam,
      noLongerOffered: [all, emptyTeam],
    },
  ] as const;

  function openQuestion({ team, ask, title }: Pick<(typeof questions)[number], "team" | "ask" | "title">) {
    const { rerender } = renderParticipants(all, [team], numbersOf("athlete-1"));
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

      rerender(participants(answers, [team], numbersOf("athlete-1")));
      await isGone(question.title);
      await waitFor(() => expect(document.activeElement).toHaveTextContent(/^Participants$/));

      rerender(participants(all, [question.team], numbersOf("athlete-1")));
      expect(screen.queryByRole("alertdialog")).toBeNull();
    },
  );

  it.each([
    [
      "Join Team",
      emptyTeam,
      addAthlete,
      { requestId: expect.any(String), gameId: "1", sideId: "7", athlete: { userId: "1" } },
    ],
    ["Leave Team", myTeam, removeAthletes, { gameId: "1", athleteIds: ["athlete-1"] }],
  ] as const)(
    "%s is sent at once without numbers, and disables every button of the team",
    async (name, team, action, input) => {
      const answer = Promise.withResolvers<never>();
      vi.mocked(action).mockReturnValue(answer.promise);
      renderParticipants(all, [team]);
      const buttons = teamButtons();

      fireEvent.click(screen.getAllByRole("button", { name })[0]);

      await waitFor(() => buttons.forEach((button) => expect(button).toBeDisabled()));
      await act(async () => answer.resolve({ kind: "worked", data: {} } as never));
      buttons.forEach((button) => expect(button).toBeEnabled());
      expect(action).toHaveBeenCalledExactlyOnceWith("alice", input);
      expect(toast.add).not.toHaveBeenCalled();
    },
  );

  it("reads the page again when an organizer has joined another team meanwhile", async () => {
    vi.mocked(addAthlete).mockResolvedValue({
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
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof addSide>>>();
    vi.mocked(addSide).mockReturnValue(answer.promise);
    const { rerender } = renderParticipants(all, [bobsTeam]);
    press("Add Team");
    press("Save");

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const isOpenWhileSaving = screen.queryByRole("button", { name: "Save" }) !== null;
    rerender(participants({ ...all, canAddTeam: false }, [bobsTeam, { ...emptyTeam, id: "8" }]));
    await act(async () =>
      answer.resolve({ kind: "worked", data: { __typename: "AddSideResponse" } }),
    );

    expect(isOpenWhileSaving).toBe(true);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toHaveTextContent(/^Participants$/));
  });
});
