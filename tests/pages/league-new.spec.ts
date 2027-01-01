import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  CreateLeagueDocument,
  CreateSeasonDocument,
  CreateTeamDocument,
} from "@/features/league/actions.generated";
import { SeasonTeamsDocument } from "@/features/league/reads/season-teams.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { answerLeagueMembers } from "../fixtures/member-answers";
import { mockSeason, mockSeasonTeam, mockSeasonTeams } from "../fixtures/mock-data/league";
import { mockMember } from "../fixtures/mock-data/members";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const ORGANIZER = { viewerMember: { id: "member-me" }, canUpdate: true };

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
  next.onFetch(
    answer(SeasonTeamsDocument, ({ seasonId }) => {
      const teams = teamsOf(seasonId).map((name) =>
        mockSeasonTeam({ id: name, name, canUpdate: true, canDelete: true }),
      );
      return { data: { league: { season: mockSeasonTeams(teams) } } };
    }),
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
  const isOver = { seasons: { edges: [{ node: mockSeason({ status: "COMPLETED" }) }] } };
  answerTeams(next, () => ["Reds"]);

  for (const [league, offered] of [
    [ORGANIZER, 1],
    [{ viewerMember: ORGANIZER.viewerMember }, 0],
    [{ ...ORGANIZER, ...isOver }, 0],
  ] as const) {
    answerLeague(next, league);
    await page.goto("/en/league/7?tab=teams");
    await expect(teamsPanel(page).getByRole("listitem")).toHaveText(["Reds"]);
    await expect(add).toHaveCount(offered);
  }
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
  await expect(teamsPanel(page).getByRole("listitem")).toHaveText(["Reds", "Golds", "Blues"]);
  await expect(add).toBeFocused();
});

test("a new season opens with its teams, and the other one is still there", async ({
  authenticatedPage: page,
  next,
}) => {
  const seasons = [{ node: mockSeason({ name: "Season 1" }) }];
  answerLeague(next, { ...ORGANIZER, seasons: { edges: seasons } });
  answerTeams(next, (seasonId) => (seasonId === "71" ? ["Reds"] : []));
  next.onFetch(
    answer(CreateSeasonDocument, ({ input }) => {
      seasons.unshift({ node: mockSeason({ id: "72", name: input.name }) });
      return {
        data: {
          createSeason: { __typename: "CreateSeasonResponse" as const, season: { id: "72" } },
        },
      };
    }),
  );
  await page.goto("/en/league/7?tab=teams");
  await expect(teamsPanel(page).getByRole("listitem")).toHaveText(["Reds"]);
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

  answerLeague(next, { ...noSeason, ...ORGANIZER });
  await page.goto("/en/league/7");
  const start = page.getByRole("button", { name: "New season" });
  await waitUntilLive(start);
  await start.click();
  const dialog = page.getByRole("dialog", { name: "New season" });
  await dialog.getByRole("textbox", { name: /^Name/ }).fill("Season 1");

  const seasons = { edges: [{ node: mockSeason({ name: "Season 1" }) }] };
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

  answerLeague(next, ORGANIZER);
  answerTeams(next, () => ["Donaudampfschifffahrtsgesellschaft"]);
  await page.goto("/en/league/7?tab=teams");
  await expect(teamsPanel(page).getByRole("button", { name: /^Options for/ })).toBeInViewport({
    ratio: 1,
  });
  expect(await scrollsSideways(page)).toBe(false);
});
