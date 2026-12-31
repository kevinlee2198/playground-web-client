import { expect, test } from "@playwright/test";
import { as } from "../helpers/data";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test("a private game looks like one that does not exist", async ({ page: annsPage, browser }) => {
  const [ann, ben] = await Promise.all([makePerson("Ann"), makePerson("Ben")]);
  const { gameId, sides } = await as(ann).makeGame({ visibility: "PRIVATE" });
  const noGameId = String(Number.MAX_SAFE_INTEGER);
  await using bensPage = await browser.newPage();

  await bensPage.goto("/en/games");
  await signIn(bensPage, ben);
  for (const id of [gameId, noGameId]) {
    await bensPage.goto(`/en/game/${id}`);
    await expect(bensPage).toHaveTitle("Playground");
    await expect(bensPage.locator("#main-content")).toHaveText(
      "This page is not available. It may be private, or the link is wrong.Return Home",
    );
  }

  await annsPage.goto(`/en/game/${gameId}`);
  await signIn(annsPage, ann);
  await expect(annsPage.getByText(`${sides[0].name} vs ${sides[1].name}`)).toBeVisible();
});
