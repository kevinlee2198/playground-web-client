import type { Page } from "@playwright/test";
import { CreateGroupDocument } from "@/features/group/actions.generated";
import { MyGroupsDocument } from "@/features/group/reads/my-groups.generated";
import { MyLeaguesDocument } from "@/features/league/reads/my-leagues.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockMyGroups } from "../fixtures/mock-data/group-page";
import { mockMyLeagues } from "../fixtures/mock-data/league";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const startButton = (page: Page) => page.getByRole("button", { name: "Start the group" });

async function openForm(page: Page) {
  await page.goto("/en/group/new");
  await waitUntilLive(startButton(page));
}

test("somebody who is signed out is asked to sign in, at the same address", async ({
  unauthenticatedPage: page,
}) => {
  await openWithoutSession(page, "/en/group/new");
});

test("a missing name stands at the field, and a group with a name opens its page", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: string[] = [];
  let finish = () => {};
  const isHeld = new Promise<void>((resolve) => (finish = resolve));
  next.onFetch(
    answer(CreateGroupDocument, async ({ input }) => {
      sent.push(input.name);
      await isHeld;
      return {
        data: {
          createGroup: { __typename: "CreateGroupResponse" as const, group: { id: "group-1" } },
        },
      };
    }),
  );
  answerGroup(next, { canUpdate: true, canLeave: false });
  answerGroupGames(next);
  await openForm(page);
  const name = page.getByRole("textbox", { name: /^Name/ });

  await startButton(page).click();
  await expect(name).toHaveAccessibleDescription("Required");
  await expect(name).toBeFocused();

  await name.fill("Tuesday Hoops");
  await startButton(page).dblclick();
  await expect.poll(() => sent).toEqual(["Tuesday Hoops"]);
  finish();

  await expect(page.getByRole("heading", { level: 1, name: "Tuesday Hoops" })).toBeVisible();
  await expect(page).toHaveURL(/\/en\/group\/group-1$/);
  await expect(page.getByText("No games yet.")).toBeVisible();
  expect(sent).toHaveLength(1);
});

test("somebody who goes back from a new group finds it among their groups", async ({
  authenticatedPage: page,
  next,
}) => {
  let groups: Parameters<typeof mockMyGroups>[0] = [];
  next.onFetch(answer(MyGroupsDocument, () => ({ data: { myGroups: mockMyGroups(groups) } })));
  next.onFetch(answer(MyLeaguesDocument, () => ({ data: { myLeagues: mockMyLeagues([]) } })));
  next.onFetch(
    answer(CreateGroupDocument, () => {
      groups = [{}];
      return {
        data: {
          createGroup: { __typename: "CreateGroupResponse" as const, group: { id: "group-1" } },
        },
      };
    }),
  );
  answerGroup(next, { canUpdate: true, canLeave: false });
  answerGroupGames(next);
  await page.goto("/en/games?tab=groups");
  const start = page.getByRole("link", { name: "Start a group" });
  await waitUntilLive(start);
  await start.click();
  await waitUntilLive(startButton(page));
  await page.getByRole("textbox", { name: /^Name/ }).fill("Tuesday Hoops");
  await startButton(page).click();
  await expect(page.getByText("No games yet.")).toBeVisible();

  await page.goBack();
  await expect(startButton(page)).toBeVisible();
  await page.goBack();

  await expect(page.getByRole("link", { name: /Tuesday Hoops/ })).toBeVisible();
});

test("the form fits on a phone", async ({ authenticatedPage: page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openForm(page);

  expect(await scrollsSideways(page)).toBe(false);
  await expect(startButton(page)).toBeInViewport({ ratio: 1 });
});
