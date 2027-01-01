import type { Page } from "@playwright/test";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { answerLeagueMembers } from "../fixtures/member-answers";
import { mockHiddenMember, mockMember, mockTypedName } from "../fixtures/mock-data/members";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { expect, test } from "../fixtures/test-fixtures";

const GROUP = "/en/group/group-1";
const LEAGUE = "/en/league/7";

const ada = mockMember({ name: "Ada", role: "ADMIN" });
const ben = mockMember({ name: "Ben" });
const sam = mockTypedName("Sam");

const people = (page: Page) => page.getByRole("list", { name: "People" }).getByRole("listitem");

async function openPeople(page: Page, address: string) {
  await page.goto(address);
  const tab = page.getByRole("tab", { name: "People" });
  await waitUntilLive(tab);
  await tab.click();
  await expect(page).toHaveURL(/\?tab=people$/);
}

test("a member of a group sees who is in it, and finds somebody by name", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroup(next);
  answerGroupGames(next, { people: () => [ada, ben, sam, mockHiddenMember()] });
  await openPeople(page, GROUP);

  await expect(people(page)).toHaveText([/Ada\s*Organizer/, /Ben/, /Sam\s*No account/, /Athlete/]);
  await expect(people(page).getByRole("link")).toHaveCount(2);

  await page.getByRole("searchbox", { name: "Find by name" }).fill("sa");
  await expect(people(page)).toHaveText([/Sam/]);
});

test("a member of a league sees its people with their teams", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLeague(next, { viewerMember: { id: ben.id } });
  answerSeason(next);
  answerLeagueMembers(next, () => [
    { ...ada, teams: [{ id: "1", name: "Reds" }] },
    mockMember({ name: "Cleo", role: "SCOREKEEPER" }),
  ]);
  await openPeople(page, LEAGUE);

  await expect(people(page)).toHaveText([/Ada\s*Reds\s*Organizer/, /Cleo\s*Scorekeeper/]);
});

test("somebody who is not in a public league has no People there, also by its address", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLeague(next);
  answerSeason(next);
  await page.goto(`${LEAGUE}?tab=people`);

  const pageTabs = page.getByRole("tablist").first().getByRole("tab");
  await expect(pageTabs).toHaveText(["Games", "Table", "Teams"]);
  await expect(page.getByRole("tabpanel", { name: "Games" })).toBeVisible();
});

test("People fits on a phone of 320 pixels, also with long names", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const long = "Donaudampfschifffahrtsgesellschaftskapitän";
  answerLeague(next, { viewerMember: { id: ben.id } });
  answerSeason(next);
  answerLeagueMembers(next, () => [
    mockMember({ name: long, role: "SCOREKEEPER", teams: [{ id: "1", name: long }] }),
    mockTypedName(long),
  ]);
  await openPeople(page, LEAGUE);
  await expect(people(page)).toHaveCount(2);

  expect(await scrollsSideways(page)).toBe(false);
});
