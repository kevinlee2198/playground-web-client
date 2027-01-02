import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/league/actions", () => ({
  addDivisions: vi.fn(),
  addTeams: vi.fn(),
  copyTeams: vi.fn(),
  removeDivision: vi.fn(),
  removeTeam: vi.fn(),
  renameDivision: vi.fn(),
  updateTeam: vi.fn(),
}));
vi.mock("@/features/membership/actions", () => ({}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => router,
}));

import { toast } from "@/components/ui/toast";
import {
  addDivisions,
  addTeams,
  copyTeams,
  removeDivision,
  removeTeam,
  renameDivision,
  updateTeam,
} from "@/features/league/actions";
import { SeasonTeams } from "@/features/league/season-teams";
import { mockSeason, mockSeasonTeam } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

const ORGANIZED = { canUpdate: true, canDelete: true, canInvite: true };
const OPEN_SEASON = mockSeason({ canUpdate: true, canAddTeams: true, canAddDivisions: true });

function seasonTeams(props: Partial<React.ComponentProps<typeof SeasonTeams>> = {}) {
  return <SeasonTeams leagueId="7" season={OPEN_SEASON} teams={[]} ownTeams={[]} {...props} />;
}

const show = (...props: Parameters<typeof seasonTeams>) => renderWithMessages(seasonTeams(...props));

const SPRING = { id: "70", name: "Spring 2026" };
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
const names = () => screen.getByRole("textbox", { name: "Names" });

async function choose(team: string, item: string) {
  await press(`Options for ${team}`);
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

async function typeTeams(text: string) {
  await press("Add teams");
  const dialog = await screen.findByRole("dialog", { name: "Add teams" });
  fireEvent.change(names(), { target: { value: text } });
  await send(dialog);
  return dialog;
}

async function send(dialog: HTMLElement) {
  fireEvent.click(await within(dialog).findByRole("button", { name: "Add teams" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(addTeams).mockResolvedValue({ kind: "worked", data: { notAdded: [] } });
});

it.each([
  ["a hex code", "#d02020", "background-color: rgb(208, 32, 32);"],
  ["a name", "red", "background-color: red;"],
  ["nothing", null, null],
  ["more than a color", "red;background-image:url(//example.test/a.png)", null],
  ["an address", "url(//example.test/a.png)", null],
])("takes the color of a team's mark from %s", (_what, color, style) => {
  show({ teams: [mockSeasonTeam({ color })] });

  const mark = document.querySelector("li [aria-hidden]")!;
  expect(mark.getAttribute("style")).toBe(style);
});

it("leads to a team's page, and offers a visitor nothing to change", () => {
  const { id, name, color, division } = mockSeasonTeam({ id: "9", name: "Reds" });
  show({ teams: [{ id, name, color, division }], season: mockSeason(), copyFrom: SPRING });

  expect(screen.getByRole("link", { name: /Reds/ })).toHaveAttribute("href", "/league/7/team/9");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("makes a team of every line, and none of an empty one", async () => {
  show();
  const twelve = Array.from({ length: 12 }, (_, index) => `Team ${index + 1}`);
  await typeTeams(`\n  ${twelve.join("  \n\n")}\n `);

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(addTeams).toHaveBeenCalledExactlyOnceWith(
    "alice",
    { seasonId: "71" },
    twelve.map((name) => ({ name, requestId: expect.any(String) })),
  );
  const ids = vi.mocked(addTeams).mock.lastCall![2].map(({ requestId }) => requestId);
  expect(new Set(ids).size).toBe(12);
});

it.each([
  ["no name", " \n ", "Required"],
  ["a name typed twice", "Reds\nGolds\nreds", "reds is there twice."],
  ["a name that a team has", "Golds\nBlues", "Blues is there twice."],
  [
    "a name of 61 characters",
    `${"a".repeat(60)}\n${"b".repeat(61)}`,
    `${"b".repeat(61)} is longer than 60 characters.`,
  ],
])("says at the field that there is %s, and sends nothing", async (_what, typed, sentence) => {
  show({ teams: [mockSeasonTeam({ name: "Blues" })] });
  await typeTeams(typed);

  await waitFor(() => expect(names()).toHaveAccessibleDescription(sentence));
  await waitFor(() => expect(names()).toHaveFocus());
  expect(names()).toHaveValue(typed);
  expect(addTeams).not.toHaveBeenCalled();
});

it("names the team that was not made, keeps it, and asks for the same one again", async () => {
  vi.mocked(addTeams).mockResolvedValueOnce({ kind: "worked", data: { notAdded: ["Blues"] } });
  show({ teams: [] });
  const dialog = await typeTeams("Reds\nBlues\nGolds");

  await waitFor(() => expect(names()).toHaveAccessibleDescription("Not added: Blues"));
  expect(names()).toHaveValue("Blues");
  await waitFor(() => expect(names()).toHaveFocus());

  await send(dialog);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const [[, , first], [, , second]] = vi.mocked(addTeams).mock.calls;
  expect(second).toEqual([first[1]]);
});

it("sends a team again that was made although its answer was lost", async () => {
  vi.mocked(addTeams).mockResolvedValueOnce({ kind: "worked", data: { notAdded: ["Blues"] } });
  const { rerender } = show();
  const dialog = await typeTeams("Reds\nBlues");
  await waitFor(() => expect(names()).toHaveValue("Blues"));
  const teams = [mockSeasonTeam({ id: "1", name: "Reds" }), mockSeasonTeam({ id: "2", name: "Blues" })];
  rerender(seasonTeams({ teams }));

  await send(dialog);

  await waitFor(() => expect(addTeams).toHaveBeenCalledTimes(2));
});

it("asks for the same team again when its name is typed in another case", async () => {
  vi.mocked(addTeams).mockResolvedValueOnce({ kind: "worked", data: { notAdded: ["Blues"] } });
  show();
  const dialog = await typeTeams("Reds\nBlues");
  await waitFor(() => expect(names()).toHaveValue("Blues"));

  fireEvent.change(names(), { target: { value: "blues" } });
  await send(dialog);

  await waitFor(() => expect(addTeams).toHaveBeenCalledTimes(2));
  const [[, , first], [, , second]] = vi.mocked(addTeams).mock.calls;
  expect(second).toEqual([{ name: "blues", requestId: first[1].requestId }]);
});

it("says that a team made a moment ago is there when its name is typed again", async () => {
  vi.mocked(addTeams).mockResolvedValueOnce({ kind: "worked", data: { notAdded: ["Blues"] } });
  const { rerender } = show();
  const dialog = await typeTeams("Reds\nBlues");
  await waitFor(() => expect(names()).toHaveValue("Blues"));
  const teams = [mockSeasonTeam({ name: "Reds" })];
  rerender(seasonTeams({ teams }));

  fireEvent.change(names(), { target: { value: "Reds" } });
  await send(dialog);

  await waitFor(() => expect(names()).toHaveAccessibleDescription("Reds is there twice."));
  expect(addTeams).toHaveBeenCalledOnce();
});

it("keeps every name when nothing was made", async () => {
  vi.mocked(addTeams).mockResolvedValue({ kind: "failed" });
  show();
  await typeTeams("Reds\nBlues");

  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(names()).toHaveValue("Reds\nBlues");
});

const captainOf = (name: string | null) => ({ captain: { person: { name } } });

it.each([
  ["the captain", { ...ORGANIZED, ...captainOf("Ada") }, "RedsCaptain: Ada", 1],
  ["a captain whose name is hidden", { ...ORGANIZED, ...captainOf(null) }, "RedsCaptain: Athlete", 1],
  ["that an organizer still has to find one", ORGANIZED, "RedsNo captain yet", 1],
  ["a member who the captain is", captainOf("Ada"), "RedsCaptain: Ada", 0],
  ["a member nothing of a missing one", {}, "Reds", 0],
])("tells %s, and offers the team's link where the server lets it be shared", (_what, team, text, links) => {
  show({ teams: [mockSeasonTeam({ name: "Reds", ...team })] });

  expect(screen.getByRole("link")).toHaveTextContent(new RegExp(`^${text}$`));
  expect(screen.queryAllByRole("button", { name: "Share the link of Reds" })).toHaveLength(links);
});

it.each([
  ["no message when teams came", [{ id: "9" }], 0],
  ["a sentence when every team was there", [], 1],
])("copies the teams of the season before only after the question, with %s", async (_what, teams, messages) => {
  vi.mocked(copyTeams).mockResolvedValue({
    kind: "worked",
    data: { __typename: "CopyTeamsResponse", teams },
  });
  show({ copyFrom: SPRING });
  await press("Copy teams from Spring 2026");
  const question = await screen.findByRole("alertdialog", { name: "Copy teams from Spring 2026" });
  expect(question).toHaveTextContent("players and its captain");
  expect(copyTeams).not.toHaveBeenCalled();

  fireEvent.click(within(question).getByRole("button", { name: "Copy teams" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(copyTeams).toHaveBeenCalledExactlyOnceWith("alice", { fromSeasonId: "70", toSeasonId: "71" });
  expect(toast.add).toHaveBeenCalledTimes(messages);
});

it("offers no copy in the league's first season", () => {
  show();

  const buttons = screen.getAllByRole("button").map(({ textContent }) => textContent);
  expect(buttons).toEqual(["Add teams", "Split into divisions"]);
});

const NORTH = { id: "n", name: "North", canDelete: false };
const SOUTH = { id: "s", name: "South", canDelete: true };
const SPLIT = { ...OPEN_SEASON, divisions: [NORTH, SOUTH] };
const reds = mockSeasonTeam({ id: "9", name: "Reds", ...ORGANIZED, canMove: true });

it("meets a league without divisions with the word in one place only", async () => {
  const { container } = show({ teams: [{ ...reds, canMove: false }], copyFrom: SPRING });
  await press("Options for Reds");
  expect(await screen.findAllByRole("menuitem")).toHaveLength(2);

  expect(container.ownerDocument.body.textContent?.match(/division/gi)).toHaveLength(1);
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});

it("offers no new division in a season that is over, where one can still be renamed", async () => {
  const over = { ...OPEN_SEASON, canAddTeams: false, canAddDivisions: false };
  const { rerender } = show({ season: over, teams: [reds] });
  expect(screen.queryByRole("button", { name: "Split into divisions" })).not.toBeInTheDocument();

  rerender(seasonTeams({ season: { ...over, divisions: [NORTH] } }));
  expect(screen.queryByRole("button", { name: "Add divisions" })).not.toBeInTheDocument();
  await press("Options for North");
  expect(await screen.findByRole("menuitem", { name: "Change the name" })).toBeInTheDocument();
});

it("stops asking for the divisions' names when the season is over meanwhile", async () => {
  const { rerender } = show({ teams: [reds] });
  await press("Split into divisions");
  await screen.findByRole("dialog");

  rerender(seasonTeams({ season: { ...OPEN_SEASON, canAddDivisions: false }, teams: [reds] }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("makes a division of every line, and says at the field that a name is there", async () => {
  vi.mocked(addDivisions).mockResolvedValue({ kind: "worked", data: { notAdded: [] } });
  show({ season: { ...SPLIT, divisions: [NORTH] } });
  await press("Add divisions");
  const dialog = await screen.findByRole("dialog", { name: "Add divisions" });
  const submit = () =>
    fireEvent.click(within(dialog).getByRole("button", { name: "Add divisions" }));
  fireEvent.change(names(), { target: { value: "South\nnorth" } });
  submit();
  await waitFor(() => expect(names()).toHaveAccessibleDescription("north is there twice."));

  fireEvent.change(names(), { target: { value: "South\nCo-ed" } });
  submit();

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(addDivisions).toHaveBeenCalledExactlyOnceWith("alice", "71", [
    { name: "South", requestId: expect.any(String) },
    { name: "Co-ed", requestId: expect.any(String) },
  ]);
});

it("shows the teams under their divisions, and those in none last", () => {
  const teams = [
    mockSeasonTeam({ id: "1", name: "Golds" }),
    mockSeasonTeam({ id: "2", name: "Blues", division: SOUTH }),
    mockSeasonTeam({ id: "3", name: "Reds", division: NORTH }),
    mockSeasonTeam({ id: "4", name: "Greens", division: { id: "made a moment ago" } }),
  ];
  const divisions = [NORTH, { ...SOUTH, canDelete: false }];
  show({ season: mockSeason({ divisions }), teams });

  const parts = screen.getAllByRole("region").map((part) => [
    within(part).getByRole("heading", { level: 2 }).textContent,
    ...within(part).getAllByRole("link").map(({ textContent }) => textContent),
  ]);
  expect(parts).toEqual([
    ["North", "Reds"],
    ["South", "Blues"],
    ["Other teams", "Golds", "Greens"],
  ]);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

const regionNames = () =>
  screen.getAllByRole("heading", { level: 2 }).map(({ textContent }) => textContent);
const blues = mockSeasonTeam({ id: "2", name: "Blues", division: SOUTH });
const golds = mockSeasonTeam({ id: "1", name: "Golds" });

it("begins with the division of the viewer's own team", () => {
  show({ season: SPLIT, teams: [golds, blues], ownTeams: [{ id: "2", division: SOUTH }] });

  expect(regionNames()).toEqual(["South", "North", "Other teams"]);
});

it("shows only the chosen division, and nothing to change about the others", () => {
  show({ season: SPLIT, teams: [golds, blues], divisionId: "s", copyFrom: SPRING });

  expect(regionNames()).toEqual(["South"]);
  const buttons = screen.getAllByRole("button").map(({ textContent }) => textContent);
  expect(buttons).toEqual(["", "Add teams"]);
});

it("keeps the keyboard at the teams when a team leaves the chosen division", async () => {
  const redsInSouth = { ...reds, division: SOUTH };
  const inPanel = (teams: (typeof reds)[]) => (
    <div id="page-panel-teams" tabIndex={-1}>
      {seasonTeams({ season: SPLIT, teams, divisionId: "s" })}
    </div>
  );
  const moved = Promise.withResolvers<Awaited<ReturnType<typeof updateTeam>>>();
  vi.mocked(updateTeam).mockReturnValue(moved.promise);
  const { rerender } = renderWithMessages(inPanel([redsInSouth]));
  await press("Options for Reds");
  const north = await screen.findByRole("menuitemradio", { name: "North" });
  fireEvent.click(north);
  await waitFor(() => expect(updateTeam).toHaveBeenCalled());

  rerender(inPanel([{ ...reds, division: NORTH }]));
  moved.resolve({ kind: "worked", data: null } as never);

  await waitFor(() => expect(document.getElementById("page-panel-teams")).toHaveFocus());
});

it("keeps the menus of a team and a division with the same id apart, and leaves the keyboard alone", () => {
  const sameAsTeam = { ...NORTH, id: reds.id };
  const sameAsSeason = mockSeasonTeam({ id: OPEN_SEASON.id, name: "Blues", ...ORGANIZED });
  show({ season: { ...SPLIT, divisions: [sameAsTeam] }, teams: [reds, sameAsSeason] });

  const ids = screen.getAllByRole("button", { name: /^Options for/ }).map(({ id }) => id);
  expect(new Set(ids).size).toBe(3);
  expect(document.body).toHaveFocus();
});

it("types new teams under their division, where another division may have the same name", async () => {
  show({ season: SPLIT, teams: [{ ...reds, division: NORTH }] });
  async function typeUnder(division: string) {
    await press(`Add teams to ${division}`);
    const dialog = await screen.findByRole("dialog", { name: `Add teams to ${division}` });
    fireEvent.change(names(), { target: { value: "Reds" } });
    await send(dialog);
  }

  await typeUnder("South");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(addTeams).toHaveBeenCalledExactlyOnceWith("alice", { seasonId: "71", divisionId: "s" }, [
    { name: "Reds", requestId: expect.any(String) },
  ]);

  await typeUnder("North");
  await waitFor(() => expect(names()).toHaveAccessibleDescription("Reds is there twice."));
  expect(addTeams).toHaveBeenCalledOnce();
});

it.each([
  ["another division", "South", "s"],
  ["none", "No division", null],
])("puts a team into %s from its menu", async (_what, option, divisionId) => {
  vi.mocked(updateTeam).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateLeagueTeamResponse" },
  });
  show({ season: SPLIT, teams: [{ ...reds, division: NORTH }] });
  await press("Options for Reds");
  const choice = await screen.findByRole("group", { name: "Division" });
  expect(within(choice).getByRole("menuitemradio", { name: "North" })).toBeChecked();

  fireEvent.click(within(choice).getByRole("menuitemradio", { name: option }));

  await waitFor(() =>
    expect(updateTeam).toHaveBeenCalledExactlyOnceWith("alice", { teamId: "9", divisionId }),
  );
});

it("sends nothing when a team stays in its division", async () => {
  show({ season: SPLIT, teams: [{ ...reds, division: NORTH }] });
  await press("Options for Reds");

  fireEvent.click(await screen.findByRole("menuitemradio", { name: "North" }));

  await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  expect(updateTeam).not.toHaveBeenCalled();
});

it("reads the page again when the chosen division is gone", async () => {
  vi.mocked(updateTeam).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "reference-1" },
  });
  show({ season: SPLIT, teams: [reds] });
  await press("Options for Reds");

  fireEvent.click(await screen.findByRole("menuitemradio", { name: "South" }));

  await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce());
  expect(toast.add).toHaveBeenCalledExactlyOnceWith({
    title: "That's no longer possible. This page now shows the latest.",
    type: "error",
  });
});

it("says in the place of the choice why a team with coming games keeps its division", async () => {
  show({ season: SPLIT, teams: [{ ...reds, division: NORTH, canMove: false }] });
  await press("Options for Reds");

  expect(
    await screen.findByText("Its division can't change while it has coming games."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("menuitemradio")).not.toBeInTheDocument();
});

it("changes the name of a division, and offers to remove only the one the server lets go", async () => {
  vi.mocked(renameDivision).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RenameDivisionResponse" },
  });
  vi.mocked(removeDivision).mockResolvedValue({
    kind: "worked",
    data: { __typename: "DeleteDivisionResponse" },
  });
  show({ season: SPLIT });
  await press("Options for North");
  const items = await screen.findAllByRole("menuitem");
  expect(items.map(({ textContent }) => textContent)).toEqual(["Change the name"]);
  fireEvent.click(items[0]);
  fireEvent.change(await screen.findByRole("textbox", { name: /^Name/ }), {
    target: { value: "West" },
  });
  await press("Save");
  await waitFor(() => expect(renameDivision).toHaveBeenCalledExactlyOnceWith("alice", "n", "West"));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  await choose("South", "Remove");
  const question = await screen.findByRole("alertdialog", { name: "Remove South?" });
  expect(removeDivision).not.toHaveBeenCalled();
  fireEvent.click(within(question).getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(removeDivision).toHaveBeenCalledExactlyOnceWith("alice", "s"));
});

it("changes the name of a team", async () => {
  vi.mocked(updateTeam).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateLeagueTeamResponse" },
  });
  show({ teams: [mockSeasonTeam({ id: "9", name: "Reds", ...ORGANIZED })] });
  await choose("Reds", "Change the name");

  fireEvent.change(await screen.findByRole("textbox", { name: /^Name/ }), {
    target: { value: "Golds" },
  });
  await press("Save");

  await waitFor(() =>
    expect(updateTeam).toHaveBeenCalledExactlyOnceWith("alice", { teamId: "9", name: "Golds" }),
  );
});

it("removes a team only after the question", async () => {
  vi.mocked(removeTeam).mockResolvedValue({
    kind: "worked",
    data: { __typename: "HardDeletedLeagueTeamResponse" },
  });
  show({ teams: [mockSeasonTeam({ id: "9", name: "Reds", ...ORGANIZED })] });
  await choose("Reds", "Remove");
  const question = await screen.findByRole("alertdialog", { name: "Remove Reds?" });
  expect(removeTeam).not.toHaveBeenCalled();

  fireEvent.click(within(question).getByRole("button", { name: "Remove" }));

  await waitFor(() => expect(removeTeam).toHaveBeenCalledExactlyOnceWith("alice", "9"));
});

const NO_LONGER = {
  title: "That's no longer possible. This page now shows the latest.",
  type: "error",
};

it("says so when the division is gone that teams were typed for", async () => {
  vi.mocked(addTeams).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "reference-1" },
  });
  const { rerender } = show({ season: SPLIT });
  await press("Add teams to South");
  const dialog = await screen.findByRole("dialog", { name: "Add teams to South" });
  fireEvent.change(names(), { target: { value: "Reds" } });
  await send(dialog);
  await waitFor(() => expect(names()).toHaveAccessibleDescription("Check the names."));
  expect(toast.add).not.toHaveBeenCalled();

  rerender(seasonTeams({ season: { ...SPLIT, divisions: [NORTH] } }));

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(toast.add).toHaveBeenCalledExactlyOnceWith(NO_LONGER);
});

it("stops asking to remove a division that somebody has put a team into", async () => {
  vi.mocked(removeDivision).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "reference-1" },
  });
  const { rerender } = show({ season: SPLIT });
  await choose("South", "Remove");
  const question = await screen.findByRole("alertdialog", { name: "Remove South?" });
  fireEvent.click(within(question).getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(toast.add).toHaveBeenCalledExactlyOnceWith(NO_LONGER));

  rerender(seasonTeams({ season: { ...SPLIT, divisions: [NORTH, { ...SOUTH, canDelete: false }] } }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});
