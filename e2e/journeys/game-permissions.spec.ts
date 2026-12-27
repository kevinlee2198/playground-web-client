import { expect, test } from "@playwright/test";
import { accountMenu } from "../../tests/fixtures/app-bar";
import { as } from "../helpers/data";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test("an owner lets someone else run her game", async ({ page: annsPage, browser }) => {
  const [ann, ben] = await Promise.all([makePerson("Ann"), makePerson("Ben")]);
  const { gameId, sides } = await as(ann).makeGame();
  const matchup = `${sides[0].name} vs ${sides[1].name}`;
  await using bensPage = await browser.newPage();
  const bensStart = bensPage.getByRole("button", { name: "Start Game" });

  await annsPage.goto(`/en/game/${gameId}`);
  await signIn(annsPage, ann);
  await expect(annsPage.getByText(matchup)).toBeVisible();
  await expect(annsPage.getByRole("button", { name: "Start Game" })).toBeVisible();

  await bensPage.goto(`/en/game/${gameId}`);
  await signIn(bensPage, ben);
  await expect(bensPage.getByText(matchup)).toBeVisible();
  await expect(bensStart).toHaveCount(0);

  await annsPage.getByRole("button", { name: "More options" }).click();
  await annsPage.getByRole("menuitem", { name: "Manage Editors" }).click();
  const editors = annsPage.getByRole("dialog", { name: "Manage Editors" });
  await expect(editors.getByText("No editors yet")).toBeVisible();
  await editors.getByRole("textbox", { name: "Search users…" }).fill(ben.username);
  await editors
    .getByRole("listitem")
    .filter({ hasText: `@${ben.username}` })
    .getByRole("button", { name: "Add Editor" })
    .click();
  await expect(editors.getByText("Editor", { exact: true })).toBeVisible();
  await expect(editors.getByText(`@${ben.username}`)).toBeVisible();

  await bensPage.reload();
  await expect(accountMenu(bensPage)).toBeVisible();
  await bensStart.click();
  await expect(bensPage.locator("#main-content").getByText("Live", { exact: true })).toBeVisible();
});
