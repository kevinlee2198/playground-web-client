import { expect, test } from "@playwright/test";
import { GameEventsDocument } from "@/features/game-page/game-events.generated";
import { as } from "../helpers/data";
import { openLive } from "../helpers/live";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test("a page stays signed in and live after its first token has run out", async ({ page }) => {
  test.setTimeout(180_000);
  const ann = await makePerson("Ann");
  const game = await as(ann).makeGame({ isStarted: true, visibility: "PRIVATE" });
  const main = page.locator("#main-content");

  await page.goto("/en/games");
  await signIn(page, ann);
  const { starts } = await openLive(page, `/en/game/${game.gameId}`, GameEventsDocument);

  const firstExpiresAt = await page.evaluate(async (): Promise<number> => {
    const response = await fetch("/api/live-token", { method: "POST" });
    return (await response.json()).expiresAt;
  });

  let startsBeforeRenewal = 0;
  await page.waitForResponse(
    async (response) => {
      if (!response.url().endsWith("/api/live-token") || !response.ok()) return false;
      startsBeforeRenewal = starts();
      return (await response.json())?.expiresAt > firstExpiresAt;
    },
    { timeout: 150_000 },
  );
  await expect
    .poll(starts, "the game's page should be live again")
    .toBeGreaterThan(startsBeforeRenewal);

  await as(ann).saveScore(game, 21, 17);
  await expect(main.getByText("21", { exact: true })).toBeVisible();
  await expect(main.getByText("17", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "End Game" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "End Game" }).click();
  await expect(main.getByText("Final", { exact: true })).toBeVisible();
});
