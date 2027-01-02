import { expect, test } from "@playwright/test";
import { as } from "../helpers/data";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test("one captain sends the score of a league game, the other confirms it, and the table counts it", async ({
  page: bensPage,
  browser,
}) => {
  const [ann, ben, cat] = await Promise.all([
    makePerson("Ann"),
    makePerson("Ben"),
    makePerson("Cat"),
  ]);
  const { leagueId, gameId } = await as(ann).makeLeagueGameToReport({ reds: ben, blues: cat });
  await using catsPage = await browser.newPage();
  const table = catsPage.getByRole("tabpanel", { name: "Table" });

  await bensPage.goto(`/en/game/${gameId}`);
  await signIn(bensPage, ben);
  await bensPage.getByRole("button", { name: "Enter Result" }).click();
  await bensPage.getByRole("spinbutton", { name: "Reds" }).fill("21");
  await bensPage.getByRole("spinbutton", { name: "Blues" }).fill("18");
  await bensPage.getByRole("button", { name: "Send Score" }).click();
  await expect(bensPage.getByText(/^Sent by Reds\./)).toBeVisible();

  await catsPage.goto(`/en/league/${leagueId}?tab=table`);
  await signIn(catsPage, cat);
  await expect(table.getByRole("row", { name: /Reds/ })).toHaveText(/Reds0000/);

  await catsPage.goto(`/en/game/${gameId}`);
  await catsPage.getByRole("button", { name: "Confirm" }).click();
  await expect(
    catsPage.locator("#main-content").getByText("Final", { exact: true }),
  ).toBeVisible();

  await catsPage.goto(`/en/league/${leagueId}?tab=table`);
  await expect(table.getByRole("row", { name: /Reds/ })).toHaveText(/Reds11002118\+3100%/);
  await expect(table.getByRole("row", { name: /Blues/ })).toHaveText(
    /BluesYour team10011821-30%/,
  );
});
