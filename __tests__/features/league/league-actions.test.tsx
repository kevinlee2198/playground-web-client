import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("@/features/membership/actions", () => ({ leaveCommunity: vi.fn() }));
vi.mock("@/features/league/actions", () => ({
  createSeason: vi.fn(),
  updateLeague: vi.fn(),
  updateSeason: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/league/autumn-league",
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams("season=71&when=earlier"),
}));

import { toast } from "@/components/ui/toast";
import { createSeason, updateLeague, updateSeason } from "@/features/league/actions";
import { LeagueActions } from "@/features/league/league-actions";
import { leaveCommunity } from "@/features/membership/actions";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { mockLeague } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

const ME = { id: "member-me" };
const pushState = vi.spyOn(window.history, "pushState");
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

async function openMenu(
  overrides: Parameters<typeof mockLeague>[0],
  canRenameSeason = overrides?.canUpdate ?? false,
) {
  renderWithMessages(
    <LatestParamsProvider>
      <LeagueActions
        league={mockLeague(overrides)}
        season={{ id: "71", name: "Season 1", canUpdate: canRenameSeason }}
      />
    </LatestParamsProvider>,
  );
  await press("More options");
  return (await screen.findAllByRole("menuitem")).map(({ textContent }) => textContent);
}

async function askTo(item: string, overrides: Parameters<typeof mockLeague>[0]) {
  await openMenu(overrides);
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
}

async function enterName(name: string, submit: string) {
  await screen.findByRole("dialog");
  fireEvent.change(screen.getByRole("textbox", { name: /^Name/ }), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: submit }));
}

beforeEach(() => {
  vi.resetAllMocks();
});

it("leaves the league after saying what happens to teams and games", async () => {
  vi.mocked(leaveCommunity).mockResolvedValue({
    kind: "worked",
    data: { __typename: "LeaveCommunityResponse" },
  });

  await askTo("Leave the league", { viewerMember: ME, canLeave: true });
  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "You are taken off your teams and out of the league's coming games.",
  );
  await press("Leave the league");

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/games?tab=groups"));
  expect(leaveCommunity).toHaveBeenCalledExactlyOnceWith("alice", { leagueId: "7" });
});

it("leads the only organizer to the people instead", async () => {
  await askTo("Leave the league", { viewerMember: ME, canLeave: false });
  expect(await screen.findByRole("alertdialog")).toHaveAccessibleName(
    "Make somebody else an organizer first",
  );
  await press("Show the people");

  expect(pushState).toHaveBeenCalledExactlyOnceWith(null, "", "?season=71&when=earlier&tab=people");
  expect(leaveCommunity).not.toHaveBeenCalled();
});

it.each([
  ["a member", { viewerMember: ME, canLeave: true }, ["Leave the league"]],
  [
    "an administrator of its organization",
    { canUpdate: true },
    ["New season", "Rename the league", "Who enters the players' numbers", "Rename the season"],
  ],
])("offers %s what they may do, and nothing else", async (_who, league, items) => {
  expect(await openMenu(league)).toEqual(items);
});

it("offers to rename the season by what the season itself allows", async () => {
  expect(await openMenu({ canUpdate: true }, false)).not.toContain("Rename the season");
});

const WHO_ENTERS = "Who enters the players' numbers";
const choice = (name: string) => screen.findByRole("radio", { name });

it("shows who enters the players' numbers, and saves another choice for the whole league", async () => {
  vi.mocked(updateLeague).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateLeagueResponse" },
  });
  await askTo(WHO_ENTERS, { canUpdate: true, statEntryMode: "SELF_REPORT" });
  const dialog = await screen.findByRole("dialog", { name: WHO_ENTERS });
  expect(dialog).toHaveTextContent("all games of the league, also the played ones");
  const options = within(dialog).getAllByRole("radio");
  expect(options.map((option) => (option as HTMLElement).getAttribute("aria-checked"))).toEqual([
    "false",
    "true",
    "false",
  ]);
  expect(options[0]).toHaveAccessibleName("Organizers and scorekeepers");
  expect(options[1]).toHaveAccessibleName("Also each player, their own");

  fireEvent.click(await choice("Also each player, for everybody"));
  await press("Save");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(updateLeague).toHaveBeenCalledExactlyOnceWith("alice", {
    leagueId: "7",
    statEntryMode: "OPEN",
  });
  expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: "Saved", type: "success" });
});

it("sends nothing when the choice stays as it was", async () => {
  await askTo(WHO_ENTERS, { canUpdate: true, statEntryMode: "MANAGER_ONLY" });
  await choice("Organizers and scorekeepers");
  await press("Save");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(updateLeague).not.toHaveBeenCalled();
});

it("keeps the choice when it could not be saved", async () => {
  vi.mocked(updateLeague).mockResolvedValue({ kind: "failed" });
  await askTo(WHO_ENTERS, { canUpdate: true });
  fireEvent.click(await choice("Organizers and scorekeepers"));
  await press("Save");

  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(await choice("Organizers and scorekeepers")).toBeChecked();
});

it("starts a new season once, also after a failure, and opens its teams", async () => {
  vi.mocked(createSeason)
    .mockResolvedValueOnce({ kind: "failed" })
    .mockResolvedValueOnce({
      kind: "worked",
      data: { __typename: "CreateSeasonResponse", season: { id: "72" } },
    });
  await askTo("New season", { canUpdate: true });
  await enterName(" Season 2 ", "New season");
  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  await press("New season");

  await waitFor(() => expect(push).toHaveBeenCalledOnce());
  expect(push.mock.lastCall![0]).toBe("/league/autumn-league?season=72&tab=teams");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const [[, first], [, second]] = vi.mocked(createSeason).mock.calls;
  expect(first).toEqual({ leagueId: "7", name: "Season 2", requestId: expect.any(String) });
  expect(second).toEqual(first);
});

it("says at the field that a league's new name is too long, and sends nothing", async () => {
  await askTo("Rename the league", { canUpdate: true });
  await enterName("a".repeat(61), "Save");

  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: /^Name/ })).toHaveAccessibleDescription(
      "Must be 60 characters or less",
    ),
  );
  expect(updateLeague).not.toHaveBeenCalled();
});

it("renames the league and the season", async () => {
  vi.mocked(updateLeague).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateLeagueResponse" },
  });
  vi.mocked(updateSeason).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateSeasonResponse" },
  });
  await askTo("Rename the league", { canUpdate: true });
  expect(await screen.findByRole("textbox", { name: /^Name/ })).toHaveValue("Autumn League");
  await enterName("Winter League", "Save");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(updateLeague).toHaveBeenCalledExactlyOnceWith("alice", {
    leagueId: "7",
    name: "Winter League",
  });

  await press("More options");
  fireEvent.click(await screen.findByRole("menuitem", { name: "Rename the season" }));
  expect(await screen.findByRole("textbox", { name: /^Name/ })).toHaveValue("Season 1");
  await enterName("Autumn 2026", "Save");
  await waitFor(() =>
    expect(updateSeason).toHaveBeenCalledExactlyOnceWith("alice", {
      seasonId: "71",
      name: "Autumn 2026",
    }),
  );
});
