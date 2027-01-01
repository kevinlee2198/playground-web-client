import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  CopyTeamsDocument,
  CreateDivisionDocument,
  CreateLeagueDocument,
  CreateSeasonDocument,
  CreateTeamDocument,
  UpdateTeamDocument,
} from "@/features/league/actions.generated";
import { SeasonTeamsDocument } from "@/features/league/reads/season-teams.generated";
import type { SeasonTeamFragment } from "@/features/league/season-teams.generated";
import { ShareInviteLinkDocument } from "@/features/membership/actions.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerLeague, answerSeason, answerSeasonTeams } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { answerLeagueMembers } from "../fixtures/member-answers";
import { MADE_UP_TOKEN } from "../fixtures/mock-data/games";
import { mockSeason, mockSeasonTeam, mockSeasonTeams } from "../fixtures/mock-data/league";
import { mockMember } from "../fixtures/mock-data/members";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const openSeason = (overrides: Parameters<typeof mockSeason>[0] = {}) => ({
  node: mockSeason({ canUpdate: true, canAddTeams: true, canAddDivisions: true, ...overrides }),
});
const ORGANIZER = {
  viewerMember: { id: "member-me" },
  canUpdate: true,
  seasons: { edges: [openSeason()] },
};
const RUN_BY_VIEWER = { canUpdate: true, canDelete: true, canInvite: true };

const startButton = (page: Page) => page.getByRole("button", { name: "Start the league" });
const teamsPanel = (page: Page) => page.getByRole("tabpanel", { name: "Teams" });

async function openForm(page: Page) {
  await page.goto("/en/league/new");
  await waitUntilLive(startButton(page));
}

async function pick(page: Page, label: RegExp, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

function answerTeams(next: NextFixture, teamsOf: (seasonId: string) => string[]) {
  answerSeason(next, { games: [] }, "teams");
  answerLeagueMembers(next, () => [mockMember({ id: "member-me", role: "ADMIN" })]);
  answerSeasonTeams(next, (seasonId) =>
    teamsOf(seasonId).map((name) => mockSeasonTeam({ id: name, name, ...RUN_BY_VIEWER })),
  );
}

test("somebody who is signed out is asked to sign in, at the same address", async ({
  unauthenticatedPage: page,
}) => {
  await openWithoutSession(page, "/en/league/new");
});

test("only who runs the league is offered to add teams, and only while the season runs", async ({
  authenticatedPage: page,
  next,
}) => {
  const add = teamsPanel(page).getByRole("button", { name: "Add teams" });
  const isOver = { seasons: { edges: [openSeason({ canAddTeams: false })] } };
  answerTeams(next, () => ["Reds"]);

  for (const [league, offered] of [
    [ORGANIZER, 1],
    [{ viewerMember: ORGANIZER.viewerMember }, 0],
    [{ ...ORGANIZER, ...isOver }, 0],
  ] as const) {
    answerLeague(next, league);
    await page.goto("/en/league/7?tab=teams");
    await expect(teamsPanel(page).getByRole("listitem")).toHaveText(["RedsNo captain yet"]);
    await expect(add).toHaveCount(offered);
  }
});

test("a visitor sees the teams without asking for their captains", async ({
  unauthenticatedPage: page,
  next,
}) => {
  answerLeague(next);
  answerSeason(next, { games: [] }, "teams");
  next.onFetch(
    answer(SeasonTeamsDocument, ({ forMembers }) => {
      expect(forMembers).toBe(false);
      const team = { id: "9", name: "Reds", color: null, division: null };
      return { data: { league: { season: mockSeasonTeams([team]) } } };
    }),
  );
  await page.goto("/en/league/7?tab=teams");

  await expect(teamsPanel(page).getByRole("listitem")).toHaveText(["Reds"]);
  await expect(teamsPanel(page).getByRole("button")).toHaveCount(0);
});

test("an organizer copies the address of a team's link", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLeague(next, ORGANIZER);
  answerTeams(next, () => ["Reds"]);
  next.onFetch(
    answer(ShareInviteLinkDocument, (variables) => {
      expect(variables).toEqual({ in: { teamId: "Reds" } });
      return {
        data: {
          shareInviteLink: {
            __typename: "ShareInviteLinkResponse" as const,
            inviteLink: { id: "link-1" },
            token: MADE_UP_TOKEN,
          },
        },
      };
    }),
  );
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async (text) => {
      document.documentElement.dataset.copied = text;
    };
  });
  await page.goto("/en/league/7?tab=teams");
  const share = teamsPanel(page).getByRole("button", { name: "Share the link of Reds" });
  await waitUntilLive(share);
  await share.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Share link" });
  await expect(dialog).toContainText("Anyone with this link can join Reds for the next 30 days.");

  await dialog.getByRole("button", { name: "Copy link" }).click();

  await expect(page.getByText("Link copied", { exact: false })).toBeVisible();
  const isAddress = await page.evaluate(
    (path) => document.documentElement.dataset.copied === window.location.origin + path,
    `/en/join/${MADE_UP_TOKEN}`,
  );
  expect(isAddress).toBe(true);
  await page.keyboard.press("Escape");
  await expect(share).toBeFocused();
});

test("the teams of the season before come into the new one, with their captains", async ({
  authenticatedPage: page,
  next,
}) => {
  const edges = [openSeason(), openSeason({ id: "70", name: "Spring 2026", canAddTeams: false })];
  answerLeague(next, { ...ORGANIZER, seasons: { edges } });
  answerSeason(next, { games: [] }, "teams");
  answerLeagueMembers(next, () => []);
  const teams: SeasonTeamFragment[] = [];
  answerSeasonTeams(next, () => teams);
  next.onFetch(
    answer(CopyTeamsDocument, (variables) => {
      expect(variables).toEqual({ fromSeasonId: "70", toSeasonId: "71" });
      teams.push(mockSeasonTeam({ captain: { person: { name: "Ada" } }, ...RUN_BY_VIEWER }));
      return {
        data: { copyTeams: { __typename: "CopyTeamsResponse" as const, teams: [{ id: "1" }] } },
      };
    }),
  );
  await page.goto("/en/league/7?tab=teams");
  const copy = teamsPanel(page).getByRole("button", { name: "Copy teams from Spring 2026" });
  await waitUntilLive(copy);
  await copy.press("Enter");
  await page.getByRole("alertdialog").getByRole("button", { name: "Copy teams" }).click();

  await expect(teamsPanel(page).getByRole("listitem")).toHaveText(["RedsCaptain: Ada"]);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(copy).toBeFocused();
});

test("the league is there after the first step, and its teams are typed on its page", async ({
  authenticatedPage: page,
  next,
}) => {
  const teams: string[] = [];
  let breaksAt = "Blues";
  next.onFetch(
    answer(CreateLeagueDocument, ({ input }) => {
      expect(input).toMatchObject({ name: "Autumn League", gameDefaults: { baseball: {} } });
      return {
        data: {
          createLeague: { __typename: "CreateLeagueResponse" as const, league: { id: "7" } },
        },
      };
    }),
  );
  answerLeague(next, ORGANIZER);
  answerTeams(next, () => teams);
  next.onFetch(
    answer(CreateTeamDocument, ({ input }) => {
      if (input.name === breaksAt) return new Response(null, { status: 500 });
      teams.push(input.name);
      return {
        data: { createLeagueTeam: { __typename: "CreateLeagueTeamResponse" as const } },
      };
    }),
  );
  await openForm(page);
  await page.getByRole("textbox", { name: /^Name/ }).fill("Autumn League");
  await pick(page, /^Sport/, "Baseball");
  await startButton(page).click();

  await expect(page.getByRole("heading", { level: 1, name: "Autumn League" })).toBeFocused();
  await expect(page).toHaveURL("/en/league/7?tab=teams");
  await expect(teamsPanel(page).getByText("No teams yet")).toBeVisible();

  await page.goto("/en/league/7?tab=teams");
  const add = teamsPanel(page).getByRole("button", { name: "Add teams" });
  await waitUntilLive(add);
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add teams" });
  const names = dialog.getByRole("textbox", { name: "Names" });
  await names.fill("Reds\nBlues\n\nGolds");
  await dialog.getByRole("button", { name: "Add teams" }).click();

  await expect(names).toHaveAccessibleDescription("Not added: Blues");
  await expect(names).toBeFocused();
  await expect(names).toHaveValue("Blues");

  breaksAt = "";
  await dialog.getByRole("button", { name: "Add teams" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(teamsPanel(page).getByRole("link")).toHaveText([/^Reds/, /^Golds/, /^Blues/]);
  await expect(add).toBeFocused();
});

test("an organizer splits a season and moves a team, and the keyboard follows it", async ({
  authenticatedPage: page,
  next,
}) => {
  const divisions: { id: string; name: string; canDelete: boolean }[] = [];
  const reds = mockSeasonTeam({ name: "Reds", ...RUN_BY_VIEWER, canMove: true });
  answerLeague(next, { ...ORGANIZER, seasons: { edges: [openSeason({ divisions })] } });
  answerSeason(next, { games: [] }, "teams");
  answerLeagueMembers(next, () => []);
  answerSeasonTeams(next, () => [reds]);
  next.onFetch(
    answer(CreateDivisionDocument, ({ input }) => {
      divisions.push({ id: input.name, name: input.name, canDelete: true });
      return {
        data: { createDivision: { __typename: "CreateDivisionResponse" as const } },
      };
    }),
  );
  next.onFetch(
    answer(UpdateTeamDocument, ({ input }) => {
      expect(input).toEqual({ teamId: "1", divisionId: "South" });
      reds.division = { id: "South" };
      return {
        data: { updateLeagueTeam: { __typename: "UpdateLeagueTeamResponse" as const } },
      };
    }),
  );
  await page.goto("/en/league/7?tab=teams");
  const split = teamsPanel(page).getByRole("button", { name: "Split into divisions" });
  await waitUntilLive(split);
  await split.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Split into divisions" });
  await dialog.getByRole("textbox", { name: "Names" }).fill("North\nSouth");
  await dialog.getByRole("button", { name: "Split into divisions" }).click();

  const parts = teamsPanel(page).getByRole("region");
  await expect(parts).toHaveText([/^NorthNo teams yet/, /^SouthNo teams yet/, /^Other teamsReds/]);
  await expect(teamsPanel(page).getByRole("button", { name: "Add divisions" })).toBeFocused();

  const menu = page.getByRole("button", { name: "Options for Reds" });
  await menu.press("Enter");
  await page.getByRole("menuitemradio", { name: "South" }).press("Enter");

  await expect(parts).toHaveText([/^NorthNo teams yet/, /^SouthReds/]);
  await expect(menu).toBeFocused();
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("who types teams for a division that is gone is told so, and the keyboard stays at the teams", async ({
  authenticatedPage: page,
  next,
}) => {
  const divisions = [{ id: "n", name: "North", canDelete: true }];
  answerLeague(next, { ...ORGANIZER, seasons: { edges: [openSeason({ divisions })] } });
  answerTeams(next, () => []);
  next.onFetch(
    answer(CreateTeamDocument, () => {
      divisions.pop();
      return {
        data: {
          createLeagueTeam: { __typename: "InputError" as const, reference: "reference-1" },
        },
      };
    }),
  );
  await page.goto("/en/league/7?tab=teams");
  const add = teamsPanel(page).getByRole("button", { name: "Add teams to North" });
  await waitUntilLive(add);
  await add.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add teams to North" });
  await dialog.getByRole("textbox", { name: "Names" }).fill("Reds");
  await dialog.getByRole("button", { name: "Add teams" }).press("Enter");

  await expect(page.getByText("That's no longer possible.", { exact: false })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(teamsPanel(page)).toBeFocused();
  await expect(teamsPanel(page).getByText("No teams yet")).toBeVisible();
});

test("a new season opens with its teams, and the other one is still there", async ({
  authenticatedPage: page,
  next,
}) => {
  const seasons = [openSeason({ name: "Season 1" })];
  answerLeague(next, { ...ORGANIZER, seasons: { edges: seasons } });
  answerTeams(next, (seasonId) => (seasonId === "71" ? ["Reds"] : []));
  next.onFetch(
    answer(CreateSeasonDocument, ({ input }) => {
      seasons.unshift(openSeason({ id: "72", name: input.name }));
      return {
        data: {
          createSeason: { __typename: "CreateSeasonResponse" as const, season: { id: "72" } },
        },
      };
    }),
  );
  await page.goto("/en/league/7?tab=teams");
  await expect(teamsPanel(page).getByRole("link")).toHaveText([/^Reds/]);
  const menu = page.getByRole("button", { name: "More options" });
  await waitUntilLive(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "New season" }).click();
  const dialog = page.getByRole("dialog", { name: "New season" });
  await dialog.getByRole("textbox", { name: /^Name/ }).fill("Season 2");
  await dialog.getByRole("button", { name: "New season" }).click();

  await expect(page).toHaveURL("/en/league/7?tab=teams&season=72");
  await expect(dialog).toHaveCount(0);
  await expect(teamsPanel(page).getByText("No teams yet")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Season" })).toContainText("Season 2");
});

test("who runs a league without a season can start one, and nobody else is offered it", async ({
  authenticatedPage: page,
  next,
}) => {
  const noSeason = { currentSeason: null, seasons: { edges: [] } };
  answerLeague(next, { ...noSeason, viewerMember: { id: "member-me" } });
  await page.goto("/en/league/7");
  await expect(page.getByText("The schedule is not out yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "New season" })).toHaveCount(0);

  answerLeague(next, { ...ORGANIZER, ...noSeason });
  await page.goto("/en/league/7");
  const start = page.getByRole("button", { name: "New season" });
  await waitUntilLive(start);
  await start.click();
  const dialog = page.getByRole("dialog", { name: "New season" });
  await dialog.getByRole("textbox", { name: /^Name/ }).fill("Season 1");

  const seasons = { edges: [openSeason({ name: "Season 1" })] };
  answerLeague(next, { ...ORGANIZER, seasons });
  answerTeams(next, () => []);
  next.onFetch(
    answer(CreateSeasonDocument, () => ({
      data: {
        createSeason: { __typename: "CreateSeasonResponse" as const, season: { id: "71" } },
      },
    })),
  );
  await dialog.getByRole("button", { name: "New season" }).click();

  await expect(page).toHaveURL("/en/league/7?season=71&tab=teams");
  await expect(teamsPanel(page).getByText("No teams yet")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Autumn League" })).toBeFocused();
});

test("the form and the teams of an organizer fit on a phone of 320 pixels", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openForm(page);
  expect(await scrollsSideways(page)).toBe(false);

  const before = openSeason({ id: "70", name: "Donaudampfschifffahrtsgesellschaftskapitän" });
  const long = { id: "d", name: "Donaudampfschifffahrtsgesellschaftskapitän", canDelete: true };
  answerTeams(next, () => ["Donaudampfschifffahrtsgesellschaft"]);
  for (const divisions of [[], [long]]) {
    answerLeague(next, { ...ORGANIZER, seasons: { edges: [openSeason({ divisions }), before] } });
    await page.goto("/en/league/7?tab=teams");
    const menus = teamsPanel(page).getByRole("button", { name: /^Options for/ });
    await expect(menus).toHaveCount(divisions.length + 1);
    for (const menu of await menus.all()) await expect(menu).toBeInViewport({ ratio: 1 });
    expect(await scrollsSideways(page)).toBe(false);
  }
});
