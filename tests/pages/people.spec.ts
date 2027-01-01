import type { Page } from "@playwright/test";
import {
  AddMemberDocument,
  ChangeMemberRoleDocument,
  InviteMembersDocument,
  RemoveMemberDocument,
  RenameMemberDocument,
} from "@/features/membership/actions.generated";
import { SearchUsersDocument } from "@/features/search/reads/search-users.generated";
import type { MemberRole } from "@/graphql/enums.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { answerLeagueMembers } from "../fixtures/member-answers";
import { mockSeason } from "../fixtures/mock-data/league";
import { mockHiddenMember, mockMember, mockTypedName } from "../fixtures/mock-data/members";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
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
    { ...ada, teams: [{ name: "Reds" }] },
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

test("an organizer adds a name, changes it, and removes it again", async ({
  authenticatedPage: page,
  next,
}) => {
  const rights = { canUpdate: true, canRemove: true };
  let members = [ada];
  answerGroup(next, { canUpdate: true, canInvite: true, canAddMember: true });
  answerGroupGames(next, { people: () => members });
  next.onFetch(
    answer(AddMemberDocument, ({ name }) => {
      members = [ada, mockTypedName(name, { id: "member-sam", ...rights })];
      return { data: { addMember: { __typename: "AddMemberResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(RenameMemberDocument, ({ memberId, name }) => {
      members = [ada, mockTypedName(name, { id: memberId, ...rights })];
      return { data: { renameMember: { __typename: "RenameMemberResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(RemoveMemberDocument, ({ memberId }) => {
      members = members.filter(({ id }) => id !== memberId);
      return { data: { removeMember: { __typename: "RemoveMemberResponse" as const } } };
    }),
  );
  await openPeople(page, GROUP);
  const dialog = page.getByRole("dialog");
  const name = dialog.getByRole("textbox", { name: /^Name/ });

  await page.getByRole("button", { name: "Add a name" }).click();
  await name.fill("Sam");
  await dialog.getByRole("button", { name: "Add a name" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(people(page)).toHaveText([/Ada/, /Sam\s*No account/]);

  await page.getByRole("button", { name: "Options for Sam" }).click();
  await page.getByRole("menuitem", { name: "Change the name" }).click();
  await name.fill("Samuel");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(people(page)).toHaveText([/Ada/, /Samuel/]);
  const options = page.getByRole("button", { name: "Options for Samuel" });
  await expect(options).toBeFocused();

  await options.click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  const question = page.getByRole("alertdialog", { name: "Remove Samuel?" });
  await question.getByRole("button", { name: "Remove" }).click();
  await expect(question).toHaveCount(0);
  await expect(people(page)).toHaveText([/Ada/]);
  await expect(page.getByRole("heading", { level: 1, name: "Tuesday Hoops" })).toBeFocused();
});

test("one of two organizers can remove the other, but leaves only by the page's menu", async ({
  authenticatedPage: page,
  next,
}) => {
  const rights = { role: "ADMIN" as const, canRemove: true, canChangeRole: true };
  answerGroup(next, { viewerMember: { id: ada.id } });
  answerGroupGames(next, {
    people: () => [mockMember({ name: "Ada", ...rights }), mockMember({ name: "Zoe", ...rights })],
  });
  await openPeople(page, GROUP);

  await page.getByRole("button", { name: "Options for Ada" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Make member"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);

  await page.getByRole("button", { name: "Options for Zoe" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Make member", "Remove"]);
});

test("after somebody is removed the focus is on the next person, or on the one before the last", async ({
  authenticatedPage: page,
  next,
}) => {
  const others = ["Ben", "Cleo", "Dora"].map((name) => mockMember({ name, canRemove: true }));
  let members = [ada, ...others];
  answerGroup(next, { viewerMember: { id: ada.id } });
  answerGroupGames(next, { people: () => members });
  next.onFetch(
    answer(RemoveMemberDocument, ({ memberId }) => {
      members = members.filter(({ id }) => id !== memberId);
      return { data: { removeMember: { __typename: "RemoveMemberResponse" as const } } };
    }),
  );
  await openPeople(page, GROUP);

  for (const [removed, focused] of [
    ["Cleo", "Dora"],
    ["Dora", "Ben"],
  ]) {
    await page.getByRole("button", { name: `Options for ${removed}` }).click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
    const question = page.getByRole("alertdialog", { name: `Remove ${removed}?` });
    await question.getByRole("button", { name: "Remove" }).click();
    await expect(question).toHaveCount(0);
    await expect(people(page).filter({ hasText: removed })).toHaveCount(0);
    await expect(page.getByRole("button", { name: `Options for ${focused}` })).toBeFocused();
  }
});

test("the only organizer of a league comes to its people in the season that was chosen", async ({
  authenticatedPage: page,
  next,
}) => {
  const seasons = ["72", "71"].map((id) => ({ node: mockSeason({ id, name: `Season ${id}` }) }));
  answerLeague(next, { viewerMember: { id: ada.id }, seasons: { edges: seasons } });
  answerSeason(next);
  answerLeagueMembers(next, () => [ada]);
  await page.goto("/en/league/autumn-league?season=71");
  const menu = page.getByRole("button", { name: "More options" });
  await waitUntilLive(menu);

  await menu.click();
  await page.getByRole("menuitem", { name: "Leave the league" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Show the people" }).click();

  await expect(page).toHaveURL(/\/en\/league\/autumn-league\?season=71&tab=people$/);
  await expect(page.getByRole("tabpanel", { name: "People" })).toBeFocused();
});

test("an organizer of a league invites somebody, and makes a member scorekeeper", async ({
  authenticatedPage: page,
  next,
}) => {
  let role: MemberRole = "MEMBER";
  const bob = mockFoundUser({ id: "bob-id", username: "bob", firstName: "Bob", lastName: "Ray" });
  const invited: unknown[] = [];
  answerLeague(next, { viewerMember: { id: ada.id }, canInvite: true });
  answerSeason(next);
  answerLeagueMembers(next, () => [
    { ...ada, canRemove: true, canChangeRole: true },
    { ...ben, role, canRemove: true, canChangeRole: true },
  ]);
  next.onFetch(
    answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([bob]) } })),
  );
  next.onFetch(
    answer(InviteMembersDocument, (variables) => {
      invited.push(variables);
      return {
        data: { inviteMembers: { __typename: "InviteMembersResponse" as const, notInvited: [] } },
      };
    }),
  );
  next.onFetch(
    answer(ChangeMemberRoleDocument, (variables) => {
      role = variables.role;
      return { data: { changeMemberRole: { __typename: "ChangeMemberRoleResponse" as const } } };
    }),
  );
  await openPeople(page, LEAGUE);
  await expect(page.getByRole("button", { name: "Add a name" })).toHaveCount(0);

  const options = page.getByRole("menuitem");
  await page.getByRole("button", { name: "Options for Ada" }).click();
  await expect(options).toHaveText(["Make scorekeeper", "Make member"]);
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);

  await page.getByRole("button", { name: "Options for Ben" }).click();
  await expect(options).toHaveText(["Make organizer", "Make scorekeeper", "Remove"]);
  await page.getByRole("menuitem", { name: "Make scorekeeper" }).click();
  await expect(people(page)).toHaveText([/Ada\s*Organizer/, /Ben\s*Scorekeeper/]);

  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite Users" });
  await dialog.getByRole("textbox", { name: "Search users to invite…" }).fill("bo");
  await dialog.getByRole("button", { name: /^Bob/ }).click();
  await dialog.getByRole("button", { name: "Send Invitations" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Invited", { exact: true })).toBeVisible();
  expect(invited).toEqual([{ in: { leagueId: "7" }, userIds: ["bob-id"] }]);
});

test("a change far down in a list of sixty people shows where it was made", async ({
  authenticatedPage: page,
  next,
}) => {
  let members = Array.from({ length: 60 }, (_, index) =>
    mockMember({ name: `Person ${index + 1}`, canChangeRole: true }),
  );
  answerLeague(next, { viewerMember: { id: ada.id }, canAddMember: true });
  answerSeason(next);
  answerLeagueMembers(next, () => members);
  next.onFetch(
    answer(ChangeMemberRoleDocument, ({ memberId, role }) => {
      members = members.map((member) => (member.id === memberId ? { ...member, role } : member));
      return { data: { changeMemberRole: { __typename: "ChangeMemberRoleResponse" as const } } };
    }),
  );
  await page.goto(`${LEAGUE}?tab=people`);
  await waitUntilLive(page.getByRole("tab", { name: "People" }));
  const row = people(page).filter({ hasText: "Person 50" });
  while ((await row.count()) === 0) {
    await people(page).last().scrollIntoViewIfNeeded();
  }

  await row.getByRole("button", { name: "Options for Person 50" }).click();
  await page.getByRole("menuitem", { name: "Make scorekeeper" }).click({ scroll: "none" });

  await expect(row).toHaveText(/Scorekeeper$/);
  await expect(row).toBeInViewport();
});

test("the first change after the tab was opened leaves the page where it is", async ({
  authenticatedPage: page,
  next,
}) => {
  let members = Array.from({ length: 18 }, (_, index) =>
    mockMember({ name: `Person ${index + 1}`, canChangeRole: true }),
  );
  answerGroup(next);
  answerGroupGames(next, { people: () => members });
  next.onFetch(
    answer(ChangeMemberRoleDocument, ({ memberId, role }) => {
      members = members.map((member) => (member.id === memberId ? { ...member, role } : member));
      return { data: { changeMemberRole: { __typename: "ChangeMemberRoleResponse" as const } } };
    }),
  );
  await openPeople(page, GROUP);
  const row = people(page).filter({ hasText: "Person 16" });

  await row.getByRole("button", { name: "Options for Person 16" }).click();
  await page.getByRole("menuitem", { name: "Make organizer" }).click();

  await expect(row).toHaveText(/Organizer$/);
  await expect(row).toBeInViewport();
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
    mockMember({ name: long, role: "SCOREKEEPER", teams: [{ name: long }] }),
    mockTypedName(long, { canUpdate: true }),
  ]);
  await openPeople(page, LEAGUE);
  await expect(people(page)).toHaveCount(2);

  expect(await scrollsSideways(page)).toBe(false);
});
