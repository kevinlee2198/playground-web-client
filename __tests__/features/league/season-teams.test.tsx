import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/league/actions", () => ({
  addTeams: vi.fn(),
  copyTeams: vi.fn(),
  removeTeam: vi.fn(),
  updateTeam: vi.fn(),
}));
vi.mock("@/features/membership/actions", () => ({}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { toast } from "@/components/ui/toast";
import { addTeams, copyTeams, removeTeam, updateTeam } from "@/features/league/actions";
import { SeasonTeams } from "@/features/league/season-teams";
import { mockSeason, mockSeasonTeam } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

const ORGANIZED = { canUpdate: true, canDelete: true, canInvite: true };
const OPEN_SEASON = mockSeason({ canUpdate: true, canAddTeams: true });

function seasonTeams(props: Partial<React.ComponentProps<typeof SeasonTeams>> = {}) {
  return <SeasonTeams leagueId="7" season={OPEN_SEASON} teams={[]} {...props} />;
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
  const { id, name, color } = mockSeasonTeam({ id: "9", name: "Reds" });
  show({ teams: [{ id, name, color }], season: mockSeason(), copyFrom: SPRING });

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

  expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual(["Add teams"]);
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
