import type { Page } from "@playwright/test";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { CloseGroupDocument, RenameGroupDocument } from "@/features/group/actions.generated";
import { GroupPageDocument } from "@/features/group/group-page.generated";
import { GroupDatesDocument } from "@/features/group/reads/group-dates.generated";
import { GroupGamesDocument } from "@/features/group/reads/group-games.generated";
import { MyGroupsDocument } from "@/features/group/reads/my-groups.generated";
import { WeeklyGamesDocument } from "@/features/group/reads/weekly-games.generated";
import { MyLeaguesDocument } from "@/features/league/reads/my-leagues.generated";
import { LeaveCommunityDocument } from "@/features/membership/actions.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { answerGroupMembers } from "../fixtures/member-answers";
import { mockGameCard, mockGameList } from "../fixtures/mock-data/game-cards";
import {
  mockGroup,
  mockGroupDate,
  mockGroupDates,
  mockMyGroups,
} from "../fixtures/mock-data/group-page";
import { mockMyLeagues } from "../fixtures/mock-data/league";
import { mockMember } from "../fixtures/mock-data/members";
import { mockWeeklyGame, mockWeeklyGames } from "../fixtures/mock-data/weekly-games";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const GROUP = "/en/group/group-1";
const ORGANIZER = { canUpdate: true, canLeave: true };

const nextPart = (page: Page) => page.getByRole("tabpanel", { name: "Next" });

async function openMenu(page: Page) {
  const menu = page.getByRole("button", { name: "More options" });
  await waitUntilLive(menu);
  await menu.click();
  return page.getByRole("menuitem");
}

test("a member answers a date, sees the cancelled one, and finds the results", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroup(next);
  answerGroupGames(next, {
    dates: () => [
      mockGroupDate(),
      mockGroupDate({
        id: "date-2",
        startDate: "2031-03-12T00:00:00Z",
        gameStatus: "CANCELLED",
        cancelNote: "The gym is closed",
      }),
      mockGroupDate({ id: "date-3", startDate: "2031-03-19T00:00:00Z", places: 8 }),
    ],
    results: [
      mockGameCard({ id: "played", gameStatus: "COMPLETE", startDate: "2026-12-01T00:00:00Z" }),
    ],
  });
  next.onFetch(
    answer(AnswerGameDocument, ({ input }) => {
      expect(input).toEqual({ gameId: "date-1", answer: "IN", token: null });
      const game = mockGroupDate({
        revision: 2,
        answers: { count: { in: 9, notAnswered: 4 }, waitingCount: 0 },
      });
      return {
        data: {
          answerGame: {
            __typename: "AnswerGameResponse" as const,
            game: { ...game, viewerAthlete: null, sides: [] },
          },
        },
      };
    }),
  );
  await page.goto(GROUP);

  await expect(page).toHaveTitle("Tuesday Hoops | Playground");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  const dates = nextPart(page).getByRole("listitem");
  await expect(dates).toHaveCount(3);
  await expect(dates.nth(1)).toContainText("The gym is closed");
  await expect(dates.nth(1).getByRole("button")).toHaveCount(0);
  await expect(dates.nth(2).getByRole("button", { name: "Join the waiting list" })).toBeVisible();

  const isIn = dates.first().getByRole("button", { name: "I'm in" });
  await waitUntilLive(isIn);
  await isIn.click();
  await expect(dates.first()).toContainText("9 of 10 in");

  await expect(await openMenu(page)).toHaveText(["Leave the group"]);
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Results" }).click();
  const results = page.getByRole("tabpanel", { name: "Results" });
  await expect(results.locator('a[href="/en/game/played"]')).toBeVisible();
  await expect(results.getByRole("link", { name: "Add a played game" })).toHaveAttribute(
    "href",
    "/en/game/played?group=group-1",
  );
  await expect(page).toHaveURL(/\/en\/group\/group-1\?tab=results$/);
});

test("an organizer renames the group, and closes it", async ({ authenticatedPage: page, next }) => {
  let group = mockGroup(ORGANIZER);
  next.onFetch(answer(GroupPageDocument, () => ({ data: { group } })));
  answerGroupGames(next);
  next.onFetch(
    answer(RenameGroupDocument, ({ input }) => {
      group = { ...group, name: input.name ?? "" };
      return { data: { updateGroup: { __typename: "UpdateGroupResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(CloseGroupDocument, () => {
      group = { ...group, status: "ARCHIVED", canUpdate: false, canAddGame: false };
      return { data: { archiveGroup: { __typename: "ArchiveGroupResponse" as const } } };
    }),
  );
  await page.goto(GROUP);
  await expect(nextPart(page).getByRole("link", { name: "Plan a game" })).toHaveAttribute(
    "href",
    "/en/game?group=group-1",
  );

  await (await openMenu(page)).filter({ hasText: "Rename" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: /^Name/ }).fill("Wednesday Hoops");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Wednesday Hoops" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await (await openMenu(page)).filter({ hasText: "Close the group" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Close the group" }).click();
  await expect(page.getByText("Basketball · Closed")).toBeVisible();
  await expect(page.getByRole("link", { name: "Plan a game" })).toHaveCount(0);
  await expect(await openMenu(page)).toHaveText(["Leave the group"]);
});

test("somebody who leaves is back at the groups, and Back does not show the group again", async ({
  authenticatedPage: page,
  next,
}) => {
  let groups: Parameters<typeof mockMyGroups>[0] = [{}];
  let group: ReturnType<typeof mockGroup> | null = mockGroup();
  next.onFetch(answer(GroupPageDocument, () => ({ data: { group } })));
  answerGroupGames(next);
  next.onFetch(
    answer(LeaveCommunityDocument, (variables) => {
      expect(variables).toEqual({ in: { groupId: "group-1" } });
      groups = [];
      group = null;
      return { data: { leaveCommunity: { __typename: "LeaveCommunityResponse" as const } } };
    }),
  );
  next.onFetch(answer(MyGroupsDocument, () => ({ data: { myGroups: mockMyGroups(groups) } })));
  next.onFetch(answer(MyLeaguesDocument, () => ({ data: { myLeagues: mockMyLeagues([]) } })));
  await page.goto("/en/games?tab=groups");
  const link = page.getByRole("link", { name: /Tuesday Hoops/ });
  await waitUntilLive(link);
  await link.click();
  const people = page.getByRole("tab", { name: "People" });
  await waitUntilLive(people);
  await people.click();
  await expect(page).toHaveURL(/\?tab=people$/);

  await (await openMenu(page)).filter({ hasText: "Leave the group" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Leave the group" }).click();

  await expect(page).toHaveURL(/\/en\/games\?tab=groups$/);
  await expect(page.getByText("No groups or leagues yet")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Games" })).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(/\/en\/group\/group-1$/);
  await expect(page.getByText("Page not found")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/en\/games\?tab=groups$/);
  await expect(page.getByText("No groups or leagues yet")).toBeVisible();
});

test("the only organizer is led to the people to make another one", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroup(next, { canUpdate: true, canLeave: false });
  answerGroupGames(next);
  await page.goto(GROUP);

  await (await openMenu(page)).filter({ hasText: "Leave the group" }).click();
  const question = page.getByRole("alertdialog", {
    name: "Make somebody else an organizer first, or close the group",
  });
  await question.getByRole("button", { name: "Show the people" }).click();

  await expect(question).toHaveCount(0);
  await expect(page.getByRole("tabpanel", { name: "People" })).toBeVisible();
});

test("a group that is not there and one the person is not in look the same", async ({
  authenticatedPage: page,
  next,
}) => {
  const errors = [
    { message: "", locations: [], path: ["group"], extensions: { classification: "FORBIDDEN" } },
  ];
  next.onFetch(
    answer(GroupPageDocument, ({ id }) =>
      id === "hidden" ? { data: { group: null }, errors } : { data: { group: null } },
    ),
  );
  const looks = [];
  for (const id of ["missing", "hidden"]) {
    await page.goto(`/en/group/${id}`);
    await expect(page.getByText("Page not found")).toBeVisible();
    looks.push(await page.locator("#main-content").innerText());
  }
  expect(looks[1]).toBe(looks[0]);
});

test("somebody who is signed out is asked to sign in, at the same address", async ({
  unauthenticatedPage: page,
}) => {
  await openWithoutSession(page, GROUP);
  await expect(page).toHaveTitle("Group | Playground");
});

test("dates that cannot be read leave the page standing, and can be tried again", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroup(next);
  answerGroupMembers(next, () => []);
  next.onFetch(
    answer(GroupGamesDocument, () => ({ data: { group: { games: mockGameList([]) } } })),
  );
  next.onFetch(
    answer(WeeklyGamesDocument, () => ({ data: { group: { gameSeries: mockWeeklyGames() } } })),
  );
  let isBroken = true;
  next.onFetch(
    answer(GroupDatesDocument, () =>
      isBroken
        ? new Response(null, { status: 500 })
        : { data: { group: { games: mockGroupDates() } } },
    ),
  );
  await page.goto(GROUP);
  await expect(page.getByRole("heading", { level: 1, name: "Tuesday Hoops" })).toBeVisible();
  await expect(nextPart(page).getByRole("alert")).toHaveText("Something went wrong");

  isBroken = false;
  const retry = nextPart(page).getByRole("button", { name: "Try again" });
  await waitUntilLive(retry);
  await retry.click();
  await expect(nextPart(page).getByRole("link", { name: "Who is in" })).toBeVisible();
});

test("the page fits on a phone of 320 pixels, also with long names", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const long = "Donaudampfschifffahrtsgesellschaft Basketball";
  answerGroup(next, { ...ORGANIZER, name: long });
  answerGroupGames(next, {
    dates: () => [
      mockGroupDate({
        court: long,
        place: { name: long, address: null, coordinates: null, venue: null },
      }),
      mockGroupDate({ id: "date-2", gameStatus: "CANCELLED", cancelNote: long }),
    ],
    weeklyGames: () => [
      mockWeeklyGame({
        name: long,
        canUpdate: true,
        regulars: [mockMember({ name: long })],
      }),
    ],
  });
  await page.goto(GROUP);
  await expect(nextPart(page).getByRole("listitem")).toHaveCount(3);

  expect(await scrollsSideways(page)).toBe(false);
  await expect(page.getByRole("button", { name: "More options" })).toBeInViewport({ ratio: 1 });
});
