import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/game-page/participant-actions", () => ({
  addAthlete: vi.fn(),
  addSide: vi.fn(),
  moveAthlete: vi.fn(),
  removeAthletes: vi.fn(),
  removeSide: vi.fn(),
}));
vi.mock("@/features/game/answers/answer-game", () => ({ answerGame: vi.fn() }));
vi.mock("@/features/game-page/reads/read-not-answered", () => ({ readNotAnswered: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

const refresh = vi.fn();
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { answerGame } from "@/features/game/answers/answer-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameParticipants } from "@/features/game-page/game-participants";
import {
  addAthlete,
  moveAthlete,
  removeAthletes,
} from "@/features/game-page/participant-actions";
import { readNotAnswered } from "@/features/game-page/reads/read-not-answered";
import { StatsStoreProvider } from "@/features/stats/stats-grid/use-stats-store";
import {
  belongsToGroup,
  MADE_UP_TOKEN,
  mockAnswers,
  mockAskedAthletes,
  mockAthletes,
  mockGame,
  mockGuest,
  mockSingles,
  mockTeam,
  mockUserRef,
  nothingAllowed,
  type MockSide,
} from "../../../tests/fixtures/mock-data/games";
import { storeOf } from "../../helpers/sortable-stats-grid";

const me = mockUserRef("1", "Me");
const bob = mockUserRef("2", "Bob");
const cat = mockUserRef("3", "Cat");

function participants(
  overrides: Partial<GameDetailFragment>,
  isComing = true,
  currentUserId: string | null = "1",
) {
  return (
    <StatsStoreProvider value={storeOf({})}>
      <GameParticipants
        game={mockGame({ id: "1", ...nothingAllowed, ...overrides })}
        currentUserId={currentUserId}
        isComing={isComing}
      />
    </StatsStoreProvider>
  );
}

const show = (...args: Parameters<typeof participants>) =>
  renderWithMessages(participants(...args));

const list = (name: string) => within(screen.getByRole("region", { name }));
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const pick = (name: string) => fireEvent.click(screen.getByRole("menuitem", { name }));
const menuItems = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

const worked = { kind: "worked", data: {} } as never;

beforeEach(() => {
  for (const action of [addAthlete, moveAthlete, removeAthletes, answerGame]) {
    vi.mocked(action).mockReset().mockResolvedValue(worked);
  }
  vi.mocked(readNotAnswered).mockReset();
  refresh.mockReset();
});

describe("who is in, waits or can't come", () => {
  it("shows everybody in one list before there are teams", () => {
    show({ sides: [], answers: mockAnswers({ withoutSide: mockAthletes(me, bob) }) });
    expect(list("In").getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("No participants yet")).toBeNull();
  });

  it("shows who has no team yet once there are teams, also after the start", () => {
    show(
      { sides: [mockTeam({ name: "Reds" })], answers: mockAnswers({ withoutSide: mockAthletes(bob) }) },
      false,
    );
    expect(list("No team yet").getByText("Bob")).toBeInTheDocument();
  });

  it("shows the waiting list in its order, and who can't make it, until the start", () => {
    const answers = mockAnswers({ waiting: mockAthletes(cat, bob), cannot: mockAthletes(me) });
    const { rerender } = show({ sides: [], answers });
    expect(
      list("Waiting").getAllByRole("listitem").map(({ textContent }) => textContent),
    ).toEqual([expect.stringContaining("Cat"), expect.stringContaining("Bob")]);
    expect(list("Can't make it").getByText("Me")).toBeInTheDocument();

    rerender(participants({ sides: [], answers }, false));
    expect(screen.queryByRole("region", { name: "Waiting" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Can't make it" })).toBeNull();
  });

  it.each([
    [true, "Nobody yet. Be the first."],
    [false, "Nobody yet"],
  ])("says that nobody is in, to somebody who may answer: %s", (canAnswer, text) => {
    show({ sides: [], canAnswer });
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});

it.each([
  ["a team game", "TEAM" as const, [mockTeam({ name: "Reds" })]],
  ["a singles game", "INDIVIDUAL" as const, []],
])("lets somebody who is in without a side leave %s once it started", async (_of, participationType, sides) => {
  const game = {
    participationType,
    sides,
    canLeave: true,
    answers: mockAnswers({ withoutSide: mockAthletes(me, bob) }),
  };
  const { rerender } = show(game);
  expect(screen.queryByRole("button", { name: "Leave Game" })).toBeNull();

  rerender(participants(game, false));
  press("Leave Game");
  await waitFor(() =>
    expect(removeAthletes).toHaveBeenCalledExactlyOnceWith("alice", {
      gameId: "1",
      athleteIds: ["athlete-1"],
    }),
  );
});

describe("joining a team before the start", () => {
  it("answers for that team, and reads the page again", async () => {
    show({
      shareToken: MADE_UP_TOKEN,
      sides: [mockTeam({ id: "7", name: "Reds", athletes: mockAthletes(bob), canAnswer: true })],
    });
    press("Join this team");

    await waitFor(() =>
      expect(answerGame).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        answer: "IN",
        sideId: "7",
        token: MADE_UP_TOKEN,
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(addAthlete).not.toHaveBeenCalled();
  });
});

describe("what an organizer may do, and a member who plays", () => {
  const teams = [mockTeam({ id: "7", name: "Reds" }), mockTeam({ id: "8", name: "Blues" })];

  it("puts somebody without a team on one", async () => {
    show({
      canAddParticipants: true,
      canManageSides: true,
      sides: teams,
      answers: mockAnswers({ withoutSide: mockAthletes(bob) }),
    });
    press("Options for Bob");
    expect(menuItems()).toEqual(["Move to Reds", "Move to Blues", "Take off"]);
    pick("Move to Blues");
    await waitFor(() =>
      expect(moveAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
        athleteId: "athlete-2",
        sideId: "8",
      }),
    );
  });

  it("lets a member who plays only put who is in on a team, not put in or take off", () => {
    show({
      canManageSides: true,
      sides: teams,
      answers: mockAnswers({
        withoutSide: mockAthletes(bob),
        waiting: mockAthletes(cat),
        asked: mockAskedAthletes(mockUserRef("4", "Dan")),
      }),
    });
    expect(screen.getAllByRole("button").map(({ ariaLabel }) => ariaLabel)).toEqual([
      "Options for Bob",
    ]);
    press("Options for Bob");
    expect(menuItems()).toEqual(["Move to Reds", "Move to Blues"]);
  });

  it("asks before taking somebody off, and never offers it for the organizer's own place", async () => {
    show({
      canAddParticipants: true,
      sides: [],
      answers: mockAnswers({ withoutSide: mockAthletes(me, bob) }),
    });
    expect(screen.queryByRole("button", { name: "Take Me off" })).toBeNull();
    press("Take Bob off");
    const question = screen.getByRole("alertdialog", { name: "Take off" });
    expect(question).toHaveTextContent("Take Bob off this game?");
    fireEvent.click(within(question).getByRole("button", { name: "Take off" }));
    await waitFor(() =>
      expect(removeAthletes).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        athleteIds: ["athlete-2"],
      }),
    );
  });

  it("puts in somebody who waits only while a place is free", async () => {
    const game = {
      canAddParticipants: true,
      sides: [],
      places: 2,
      answers: mockAnswers({
        count: { in: 1, notAnswered: null, cannot: null },
        waitingCount: 1,
        waiting: mockAthletes(bob),
      }),
    };
    const full = { ...game, answers: { ...game.answers, count: { ...game.answers.count, in: 2 } } };
    const { rerender } = show(full);
    expect(screen.queryByRole("button", { name: "Options for Bob" })).toBeNull();

    rerender(participants(game));
    press("Options for Bob");
    pick("Put in");
    await waitFor(() =>
      expect(addAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
        requestId: expect.any(String),
        gameId: "1",
        sideId: undefined,
        athlete: { userId: "2" },
      }),
    );
  });
});

describe("the people who were asked and have not answered", () => {
  const asked = (notAnswered: number) => ({
    sides: [],
    answers: mockAnswers({
      count: { in: 0, notAnswered, cannot: 0 },
      asked: mockAskedAthletes(cat),
    }),
  });

  it("are listed until the start, and an organizer may put them in", async () => {
    const game = { ...asked(1), canAddParticipants: true };
    const { rerender } = show(game);
    expect(list("Not answered").getAllByRole("listitem")).toHaveLength(1);
    press("Put Cat in");
    await waitFor(() =>
      expect(addAthlete).toHaveBeenCalledExactlyOnceWith(
        "alice",
        expect.objectContaining({ athlete: { userId: "3" } }),
      ),
    );

    rerender(participants(game, false));
    expect(screen.queryByRole("region", { name: "Not answered" })).toBeNull();
  });

  it("stand in one list with the silent members of the group", async () => {
    vi.mocked(readNotAnswered).mockResolvedValue({
      kind: "loaded",
      data: {
        edges: [{ node: { id: "member-2", person: { name: "Bob", user: bob } } }],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    });
    show({ ...belongsToGroup, ...asked(2) });
    expect(await list("Not answered").findByText("Bob")).toBeInTheDocument();
    expect(list("Not answered").getByText("Cat")).toBeInTheDocument();
  });

  it("read no members when nobody else in the group is silent", () => {
    show({ ...belongsToGroup, ...asked(1) });
    expect(list("Not answered").getByText("Cat")).toBeInTheDocument();
    expect(readNotAnswered).not.toHaveBeenCalled();
  });
});

describe("the members of the group who have not answered", () => {
  const game = {
    ...belongsToGroup,
    canAddParticipants: true,
    sides: [],
    answers: mockAnswers({ count: { in: 0, notAnswered: 1, cannot: 0 } }),
  };
  const loaded = {
    kind: "loaded" as const,
    data: {
      edges: [{ node: { id: "member-2", person: { name: "Bob", user: bob } } }],
      pageInfo: { hasNextPage: false, endCursor: null },
    },
  };

  it("offers Put in for each of them", async () => {
    vi.mocked(readNotAnswered).mockResolvedValue(loaded);
    show(game);
    fireEvent.click(await screen.findByRole("button", { name: "Put Bob in" }));
    await waitFor(() => expect(addAthlete).toHaveBeenCalledOnce());
  });

  it("keeps the request id for a retry", async () => {
    vi.mocked(readNotAnswered).mockResolvedValue(loaded);
    vi.mocked(addAthlete).mockResolvedValue({ kind: "failed" });
    show(game);
    const putIn = await screen.findByRole("button", { name: "Put Bob in" });
    fireEvent.click(putIn);
    await waitFor(() => expect(putIn).toBeEnabled());
    fireEvent.click(putIn);
    await waitFor(() => expect(addAthlete).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(addAthlete).mock.calls.map(([, input]) => input);
    expect(second).toEqual(first);
  });

  it("offers Retry when they could not be read", async () => {
    vi.mocked(readNotAnswered).mockResolvedValueOnce({ kind: "failed" }).mockResolvedValue(loaded);
    show(game);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await list("Not answered").findByText("Bob")).toBeInTheDocument();
  });

  it("reads them again when the game changed", async () => {
    vi.mocked(readNotAnswered).mockResolvedValue(loaded);
    const { rerender } = show({ ...game, revision: 1 });
    await screen.findByText("Bob");
    rerender(participants({ ...game, revision: 2 }));
    await waitFor(() => expect(readNotAnswered).toHaveBeenCalledTimes(2));
  });
});

describe("a league's team", () => {
  const [mine, silent, coming] = mockAthletes(me, bob, cat);
  const team = (overrides: Partial<MockSide> = {}) =>
    mockTeam({
      id: "7",
      name: "Hawks",
      athletes: [mine, { ...silent, answer: null }, coming],
      answers: { in: 2, notAnswered: 1, cannot: 1 },
      cannot: mockAthletes(mockUserRef("4", "Dan")),
      canAddParticipants: true,
      ...overrides,
    });
  const league = { kind: "REGULAR" as const };

  it("tells its captain who is silent and who can't come, and offers Put in and Take off", async () => {
    show({ ...league, sides: [team()] });
    expect(screen.getByText("2 in · 1 can't · 1 not answered · 5 play")).toBeInTheDocument();
    expect(screen.getByText("Not answered")).toBeInTheDocument();
    expect(screen.getByText("Dan")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take Cat off" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Take Me off" })).toBeNull();

    press("Options for Bob");
    expect(menuItems()).toEqual(["Put in", "Take off"]);
    pick("Put in");
    await waitFor(() =>
      expect(addAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
        requestId: expect.any(String),
        gameId: "1",
        sideId: "7",
        athlete: { userId: "2" },
      }),
    );
  });

  it("offers nothing to the other players, and does not say who is silent to who may not know", () => {
    show({
      ...league,
      sides: [
        team({
          canAddParticipants: false,
          cannot: null,
          answers: { in: 2, notAnswered: null, cannot: null },
        }),
      ],
    });
    expect(screen.getByText("2 in")).toBeInTheDocument();
    expect(screen.queryByText("Not answered")).toBeNull();
    expect(screen.queryAllByRole("button")).toEqual([]);
  });
});

describe("a singles game before the start", () => {
  const buttons = () => screen.queryAllByRole("button").map(({ ariaLabel }) => ariaLabel);
  const singles = { participationType: "INDIVIDUAL" as const, places: 2 };
  const mine = mockSingles(me, { id: "7" });

  it("asks an organizer before taking the other person off, and leaves their own place to the answer", async () => {
    show({ ...singles, canAddParticipants: true, sides: [mine, mockSingles(bob, { id: "8" })] });
    expect(buttons()).toEqual(["Take Bob off"]);

    press("Take Bob off");
    const question = screen.getByRole("alertdialog", { name: "Take off" });
    expect(question).toHaveTextContent("Take Bob off this game?");
    expect(removeAthletes).not.toHaveBeenCalled();
    fireEvent.click(within(question).getByRole("button", { name: "Take off" }));
    await waitFor(() =>
      expect(removeAthletes).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        athleteIds: ["athlete-2"],
      }),
    );
  });

  it("lets a player take off the guest they brought", () => {
    const guest = mockSingles(mockGuest("Gus"), { id: "8" });
    guest.athletes = guest.athletes.map((athlete) => ({ ...athlete, broughtByViewer: true }));
    show({ ...singles, sides: [mine, guest] });
    expect(buttons()).toEqual(["Take Gus off"]);
  });
});

it("lets whoever brought a guest take that guest off, and nobody else", () => {
  const [guest, other] = mockAthletes(mockGuest("Gus"), bob);
  show({
    sides: [],
    answers: mockAnswers({ withoutSide: [{ ...guest, broughtByViewer: true }, other] }),
  });
  expect(screen.getAllByRole("button").map((button) => button.ariaLabel)).toEqual(["Take Gus off"]);
});

describe("a visitor", () => {
  const [reds, blues] = [
    mockTeam({ id: "7", name: "Reds", athletes: mockAthletes(bob, mockGuest("Gus")) }),
    mockTeam({ id: "8", name: "Blues" }),
  ];
  const withoutSide = mockAthletes(cat, mockGuest("Gil"));
  const singles = [mockSingles(bob, { id: "7" }), mockSingles(mockGuest("Gus"), { id: "8" })];

  function shownTo(currentUserId: string | null, ...[game, isComing]: Parameters<typeof show>) {
    const { container, unmount } = show(game, isComing, currentUserId);
    const shown = {
      text: container.textContent,
      links: screen.queryAllByRole("link").map((link) => link.getAttribute("href")),
      buttons: screen.queryAllByRole("button").length,
    };
    unmount();
    return shown;
  }

  it.each<[string, Partial<GameDetailFragment>, string[]]>([
    [
      "with teams",
      { canAnswer: true, sides: [reds, blues], answers: mockAnswers({ withoutSide }) },
      ["Reds", "Bob", "Gus", "Blues", "No team yet", "Cat", "Gil"],
    ],
    [
      "without teams yet",
      { canAnswer: true, sides: [], answers: mockAnswers({ withoutSide }) },
      ["In", "Cat", "Gil"],
    ],
    ["of singles", { participationType: "INDIVIDUAL", sides: singles }, ["Bob", "Gus"]],
    ["of a league", { kind: "REGULAR", sides: [reds, blues] }, ["Reds", "Bob", "Gus", "Blues"]],
  ])("sees the people in a game %s as a stranger does, and no button or mark", (_of, game, texts) => {
    for (const isComing of [true, false]) {
      const shown = shownTo(null, game, isComing);
      for (const text of texts) expect(shown.text).toContain(text);
      expect(shown.text).not.toContain("You");
      expect(shown.buttons).toBe(0);
      expect(shown).toEqual(shownTo("stranger", game, isComing));
    }
  });
});
