import type { Page } from "@playwright/test";
import {
  CreateGameDocument,
  UpdateGameDocument,
} from "@/features/game-page/game-lifecycle.generated";
import type { CreateGameInput, UpdateGameInput } from "@/graphql/inputs.generated";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerGroupsToAddTo } from "../fixtures/group-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { belongsToGroup, belongsToNothing } from "../fixtures/mock-data/games";
import { sundayTennis, tuesdayHoops } from "../fixtures/mock-data/groups";
import { expect, test } from "../fixtures/test-fixtures";

const inTheGroup = {
  ...belongsToGroup,
  startDate: "2031-03-04T18:00:00Z",
  visibility: "PRIVATE",
  canAnswer: true,
} as const;

async function openEdit(page: Page) {
  const menuButton = page.getByRole("button", { name: "More options" });
  await waitUntilLive(menuButton);
  await menuButton.click();
  await page.getByRole("menuitem", { name: "Edit Game" }).click();
  return page.getByRole("dialog", { name: "Edit Game" });
}

test("a member plans a game from their group, and is asked on its page whether they are in", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: CreateGameInput[] = [];
  answerGroupsToAddTo(next, [sundayTennis, tuesdayHoops]);
  answerGamePage(next, inTheGroup);
  next.onFetch(
    answer(CreateGameDocument, ({ input }) => {
      sent.push(input);
      if (sent.length === 1) return new Response(null, { status: 500 });
      return {
        data: { createGame: { __typename: "CreateGameResponse" as const, game: { id: "game-1" } } },
      };
    }),
  );
  await page.goto("/en/game?group=group-1");
  const group = page.getByRole("combobox", { name: "Group" });
  await expect(group).toContainText("Tuesday Hoops");
  await expect(page.getByText("Who can see this: Only Tuesday Hoops")).toBeVisible();
  await page.getByPlaceholder("Select a sport").click();
  await page.getByRole("option", { name: "Baseball" }).click();
  const create = page.getByRole("button", { name: "Create Game" });
  await create.click();

  await expect(
    page.getByRole("dialog", { name: "Something went wrong. Try again." }),
  ).toBeVisible();
  await expect(group).toContainText("Tuesday Hoops");
  await expect(page.getByRole("combobox", { name: /^Sport/ })).toHaveValue("Baseball");
  await create.click();

  await expect(page).toHaveURL(/\/game\/game-1$/);
  await expect(page.getByRole("region", { name: "Are you in?" })).toBeVisible();
  expect(sent[0]).toMatchObject({ groupId: "group-1", sport: { baseball: {} } });
  expect(sent[0]).not.toHaveProperty("visibility");
  expect(sent[1]).toEqual(sent[0]);
});

test("after choosing a group the keyboard comes to the chosen answer of who can see the game", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroupsToAddTo(next, [sundayTennis]);
  await page.goto("/en/game");
  const group = page.getByRole("combobox", { name: "Group" });
  await waitUntilLive(group);
  await group.press("Enter");
  await page.getByRole("option", { name: "Sunday Tennis" }).click();
  await expect(group).toContainText("Sunday Tennis");
  await group.press("Tab");

  const onlyTheGroup = page.getByRole("radio", { name: "Only Sunday Tennis" });
  await expect(onlyTheGroup).toBeFocused();
  await expect(onlyTheGroup).toBeChecked();
});

test("a game is moved into a group and taken out again, and a failed save keeps the choice", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: UpdateGameInput[] = [];
  const asPlanned = { ...inTheGroup, ...belongsToNothing, canChangeGroup: true };
  answerGroupsToAddTo(next, [tuesdayHoops]);
  answerGamePage(next, { ...asPlanned, visibility: "PROTECTED", revision: 1 });
  next.onFetch(
    answer(UpdateGameDocument, ({ input }) => {
      sent.push(input);
      if (sent.length === 1) return new Response(null, { status: 500 });
      const isIn = sent.length === 2;
      answerGamePage(next, {
        ...(isIn ? { ...inTheGroup, canChangeGroup: true } : asPlanned),
        revision: sent.length,
      });
      return { data: { updateGame: { __typename: "UpdateGameResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-1");
  const audience = (who: string) => page.getByRole("main").getByText(`Who can see this: ${who}`);
  await expect(audience("Everyone, joining by invitation")).toBeVisible();

  const dialog = await openEdit(page);
  const group = dialog.getByRole("combobox", { name: "Group" });
  await expect(group).toContainText("None");
  await group.click();
  await page.getByRole("option", { name: "Tuesday Hoops" }).click();
  await expect(dialog.getByText("Everyone in Tuesday Hoops will see this game.")).toBeVisible();
  await expect(dialog.getByText("Who can see this: Only Tuesday Hoops")).toBeVisible();
  const save = dialog.getByRole("button", { name: "Save" });
  await save.click();
  await expect(
    page.getByRole("dialog", { name: "Something went wrong. Try again." }),
  ).toBeVisible();
  await expect(group).toContainText("Tuesday Hoops");
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(audience("Only Tuesday Hoops")).toBeVisible();

  await openEdit(page);
  await expect(group).toHaveCount(0);
  await dialog.getByRole("switch", { name: "Take out of the group" }).click();
  await expect(dialog.getByText("Who can see this: Only the people in this game")).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(audience("Only the people in this game")).toBeVisible();

  const movedIn = { id: "game-1", groupId: "group-1", visibility: "PRIVATE" };
  expect(sent).toEqual([movedIn, movedIn, { id: "game-1", groupId: null }]);
});

test("a member who planned a game of the group cannot take it out in Edit", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, { ...inTheGroup, canSetVisibility: false });
  await page.goto("/en/game/game-1");
  const dialog = await openEdit(page);

  await expect(dialog.getByText("Who can see this: Only Tuesday Hoops")).toBeVisible();
  await expect(dialog.getByRole("switch", { name: "Take out of the group" })).toHaveCount(0);
  await expect(dialog.getByRole("combobox", { name: "Group" })).toHaveCount(0);
});
