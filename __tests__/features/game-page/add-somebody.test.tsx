import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { foundPeople } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { storeOf } from "../../helpers/sortable-stats-grid";
import {
  belongsToGroup,
  mockAthletes,
  mockGuest,
  mockLoggedGame,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  nothingAllowed,
  tennisDoubles,
  type MockGame,
} from "../../../tests/fixtures/mock-data/games";
import { mockGroupPeople } from "../../../tests/fixtures/mock-data/groups";
import { mockFoundUser } from "../../../tests/fixtures/mock-data/search";

const { addAthlete, readGroupPeople, readGuests, readSearchUsers } = vi.hoisted(() => ({
  addAthlete: vi.fn(),
  readGroupPeople: vi.fn(),
  readGuests: vi.fn(),
  readSearchUsers: vi.fn(),
}));

vi.mock("@/features/game-page/participant-actions", () => ({
  addAthlete,
  addSide: vi.fn(),
  moveAthlete: vi.fn(),
  removeAthletes: vi.fn(),
  removeSide: vi.fn(),
}));
vi.mock("@/features/search/reads/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/features/game-page/reads/read-guests", () => ({ readGuests }));
vi.mock("@/features/game-page/reads/read-group-people", () => ({ readGroupPeople }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { GameParticipants } from "@/features/game-page/game-participants";
import { StatsStoreProvider } from "@/features/stats/stats-grid/use-stats-store";

const me = mockUserRef("me", "Dev");
const bob = mockUserRef("bob-id", "Bob");
const priya = mockFoundUser({
  id: "priya-id",
  username: "priya",
  firstName: "Priya",
  lastName: "Shah",
  displayName: "Priya Shah",
});

const reds = mockTeam({ id: "reds", name: "Reds", athletes: mockAthletes(me) });
const blues = mockTeam({ id: "blues", name: "Blues", athletes: mockAthletes(bob) });
const teamGame = {
  sportType: "BASEBALL",
  metadata: { __typename: "BaseballGameMetadata" },
  participationType: "TEAM",
  sides: [reds, blues],
  ...nothingAllowed,
  canAddParticipants: true,
} as unknown as Partial<MockGame>;

function renderGame(overrides: Partial<MockGame> = {}) {
  const game = mockLoggedGame({ ...teamGame, ...overrides });
  return renderWithMessages(
    <StatsStoreProvider value={storeOf({})}>
      <GameParticipants game={game} currentUserId="me" isComing={false} />
    </StatsStoreProvider>,
  );
}

const offers = () =>
  screen
    .queryAllByRole("button", { name: /^Add somebody/ })
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);

function openPicker(name = "Add somebody to Blues") {
  fireEvent.click(screen.getByRole("button", { name }));
  return within(screen.getByRole("dialog", { name }));
}

function search(picker: ReturnType<typeof openPicker>, text: string) {
  fireEvent.change(picker.getByLabelText("Add Players"), { target: { value: text } });
}

const nobody = { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };

beforeEach(() => {
  addAthlete.mockReset().mockResolvedValue({ kind: "worked", data: {} });
  readSearchUsers.mockReset().mockResolvedValue(foundPeople(priya));
  readGuests.mockReset().mockResolvedValue({
    kind: "loaded",
    data: { ...nobody, edges: [{ node: { id: "7", displayName: "Prince" } }] },
  });
  readGroupPeople.mockReset().mockResolvedValue({
    kind: "loaded",
    data: mockGroupPeople([{ id: "member-2", name: "Prudence" }]),
  });
});

describe("somebody added to a played game afterwards", () => {
  it.each([
    ["an account", /^Priya Shah/, { userId: "priya-id" }],
    ["a name from an earlier game", "Prince", { guestId: "7" }],
    ["a member of the group without an account", /^Prudence/, { memberId: "member-2" }],
    ["a new name", "Add “Pr”", { guestName: "Pr" }],
  ])("goes out as what they are: %s", async (_who, name, athlete) => {
    renderGame(belongsToGroup);
    const picker = openPicker();
    search(picker, "Pr");
    fireEvent.click(await picker.findByRole("button", { name }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(addAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
      requestId: expect.any(String),
      gameId: "game-logged-1",
      sideId: "blues",
      athlete,
    });
  });

  it("is sent again with the same requestId after a failure, and the next one with their own", async () => {
    addAthlete.mockResolvedValueOnce({ kind: "failed" });
    renderGame();
    const picker = openPicker();
    search(picker, "Jamie");
    const add = await picker.findByRole("button", { name: "Add “Jamie”" });
    fireEvent.click(add);
    await waitFor(() => expect(addAthlete).toHaveBeenCalledOnce());
    await waitFor(() => expect(add).toBeEnabled());
    expect(picker.getByLabelText("Add Players")).toHaveValue("Jamie");
    fireEvent.click(add);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const again = openPicker();
    search(again, "Jamie");
    fireEvent.click(await again.findByRole("button", { name: "Add “Jamie”" }));
    await waitFor(() => expect(addAthlete).toHaveBeenCalledTimes(3));

    const [first, second, third] = addAthlete.mock.calls.map(([, { requestId }]) => requestId);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it("is looked for in an empty box when the dialog is opened again", async () => {
    renderGame();
    const picker = openPicker();
    search(picker, "Jamie");
    fireEvent.click(picker.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(openPicker().getByLabelText("Add Players")).toHaveValue("");
  });

  it("is not somebody who is in the game already, on either team", async () => {
    readSearchUsers.mockResolvedValue(
      foundPeople(mockFoundUser({ ...priya, id: "bob-id", username: "bob", firstName: "Bob" })),
    );
    renderGame();
    const picker = openPicker("Add somebody to Reds");
    expect(picker.queryByRole("button", { name: "Add me" })).toBeNull();
    search(picker, "Bob");

    expect(await picker.findByText("Chosen")).toBeInTheDocument();
    expect(picker.queryByRole("button", { name: /^Bob/ })).toBeNull();
  });

  it("can be the organizer", async () => {
    renderGame({ sides: [mockTeam({ id: "reds", name: "Reds" }), blues] });
    fireEvent.click(openPicker().getByRole("button", { name: "Add me" }));

    await waitFor(() =>
      expect(addAthlete).toHaveBeenCalledExactlyOnceWith(
        "alice",
        expect.objectContaining({ sideId: "blues", athlete: { userId: "me" } }),
      ),
    );
  });

  it("is chosen from the group's people as they are now, after a refusal", async () => {
    addAthlete.mockResolvedValue({ kind: "refused", error: { __typename: "RefusedError" } });
    renderGame(belongsToGroup);
    const picker = openPicker();
    const prudence = await picker.findByRole("button", { name: "Prudence" });
    readGroupPeople.mockResolvedValue({
      kind: "loaded",
      data: mockGroupPeople([{ id: "member-3", name: "Kim" }]),
    });
    prudence.focus();
    fireEvent.click(prudence);

    expect(await picker.findByRole("button", { name: "Kim" })).toBeInTheDocument();
    expect(picker.queryByRole("button", { name: "Prudence" })).toBeNull();
    expect(picker.getByLabelText("Add Players")).toHaveFocus();
  });
});

it.each<[string, Partial<MockGame>, string]>([
  ["in a played game, where they can be added again", {}, "Are you sure you want to remove Bob from this team?"],
  [
    "in a planned game",
    { recording: null },
    "Are you sure you want to remove Bob from this team? This action cannot be undone.",
  ],
])("the question before somebody is taken off a team: %s", (_where, overrides, question) => {
  renderGame({ sides: [blues], ...overrides });
  fireEvent.click(screen.getByRole("button", { name: "Remove member Bob" }));

  expect(screen.getByRole("alertdialog", { name: "Remove member" })).toHaveAccessibleDescription(
    question,
  );
});

describe("Add somebody", () => {
  const doubles = { ...teamGame, ...tennisDoubles } as Partial<MockGame>;
  const pair = mockTeam({ id: "reds", name: "Reds", athletes: mockAthletes(me, mockGuest("Gus")) });

  it.each<[string, Partial<MockGame>, string[]]>([
    ["on each team", {}, ["Add somebody to Reds", "Add somebody to Blues"]],
    ["to nobody else", { canAddParticipants: false }, []],
    ["not in a planned game", { recording: null }, []],
    ["not on a full team", { ...doubles, sides: [pair, blues] }, ["Add somebody to Blues"]],
  ])("is offered %s", (_where, overrides, expected) => {
    renderGame(overrides);
    expect(offers()).toEqual(expected);
  });

  const singles = { ...mockLoggedGame(nothingAllowed), canAddParticipants: true };

  it("is not offered in singles with two sides", () => {
    renderGame(singles);
    expect(offers()).toEqual([]);
  });

  const emptyPlace = mockSingles(null, { id: "side-2" });

  it.each<[string, Partial<MockGame>, string[]]>([
    ["on a place somebody left", { sides: [mockSingles(me), emptyPlace] }, ["Add somebody to Side 2"]],
    [
      "on the place and for a new side while one is missing",
      { sides: [emptyPlace] },
      ["Add somebody to Side 1", "Add somebody"],
    ],
    [
      "not on the place of somebody without a name",
      { sides: [mockSingles(me), mockSingles(nameless, { id: "side-2" })] },
      [],
    ],
    [
      "not to whoever may not add people",
      { sides: [mockSingles(me), emptyPlace], canAddParticipants: false },
      [],
    ],
  ])("is offered in singles %s", (_where, overrides, expected) => {
    renderGame({ ...singles, ...overrides });
    expect(offers()).toEqual(expected);
  });

  it("puts the person in the empty place", async () => {
    renderGame({ ...singles, sides: [mockSingles(me, { id: "side-1" }), emptyPlace] });
    const picker = openPicker("Add somebody to Side 2");
    search(picker, "Pri");
    fireEvent.click(await picker.findByRole("button", { name: /^Priya Shah/ }));

    await waitFor(() =>
      expect(addAthlete).toHaveBeenCalledExactlyOnceWith("alice", {
        requestId: expect.any(String),
        gameId: "game-logged-1",
        sideId: "side-2",
        athlete: { userId: "priya-id" },
      }),
    );
  });

  it("is offered in singles while a side is missing, and names no side", async () => {
    renderGame({ ...singles, sides: [mockSingles(me, { id: "side-1" })] });
    expect(offers()).toEqual(["Add somebody"]);
    const picker = openPicker("Add somebody");
    search(picker, "Pri");
    fireEvent.click(await picker.findByRole("button", { name: /^Priya Shah/ }));

    await waitFor(() => expect(addAthlete).toHaveBeenCalledOnce());
    expect(addAthlete.mock.calls[0][1]).toEqual({
      requestId: expect.any(String),
      gameId: "game-logged-1",
      athlete: { userId: "priya-id" },
    });
  });
});
