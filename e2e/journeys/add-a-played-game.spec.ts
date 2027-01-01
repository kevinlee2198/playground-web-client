import { expect, test } from "@playwright/test";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test("somebody added to a played game finds the message, and the game behind it", async ({
  page: annsPage,
  browser,
}) => {
  const [ann, ben] = await Promise.all([makePerson("Ann"), makePerson("Ben")]);
  const main = annsPage.locator("#main-content");
  const teamTwo = main.getByRole("group", { name: "Team 2", exact: true });
  await using bensPage = await browser.newPage();

  await annsPage.goto("/en/games");
  await signIn(annsPage, ann);
  await main.getByRole("link", { name: "Create Game" }).click();
  await main.getByRole("link", { name: "Add a played game" }).click();
  await expect(annsPage).toHaveURL(/\/en\/game\/played$/);
  await annsPage.getByPlaceholder("Select a sport").click();
  await annsPage.getByRole("option", { name: "Baseball", exact: true }).click();
  await main.getByLabel("Start Time").fill("00:00");
  await teamTwo.getByLabel("Add Players").fill(ben.username);
  await teamTwo.getByRole("button", { name: `@${ben.username}` }).click();
  await teamTwo.getByLabel("Team Name").fill("Reds");
  await main.getByRole("spinbutton", { name: "You" }).fill("5");
  await main.getByRole("spinbutton", { name: "Reds" }).fill("4");
  await main.getByRole("button", { name: "Save", exact: true }).click();
  await expect(annsPage).toHaveURL(/\/en\/game\/\d+\?token=/);
  await expect(main.getByText(/^Played .* 12:00 AM/)).toBeVisible();
  const { pathname: gamePath } = new URL(annsPage.url());

  await bensPage.goto("/en/games");
  await signIn(bensPage, ben);
  await bensPage.getByRole("button", { name: "Notifications, 1 new", exact: true }).click();
  await bensPage
    .getByRole("dialog")
    .getByRole("link", { name: /added you to a Baseball game/ })
    .click();
  await expect(bensPage).toHaveURL(({ pathname }) => pathname === gamePath);
  await expect(
    bensPage.locator("#main-content").getByText("Reds", { exact: true }).first(),
  ).toBeVisible();
});
