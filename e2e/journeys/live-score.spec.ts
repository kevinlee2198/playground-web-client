import { expect, test } from "@playwright/test";
import { GameEventsDocument } from "@/features/game-page/game-events.generated";
import { as } from "../helpers/data";
import { openLive } from "../helpers/live";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test(
  "a score shows on the other person's page at once",
  { tag: "@engines" },
  async ({ page: annsPage, browser }) => {
    const [ann, ben] = await Promise.all([makePerson("Ann"), makePerson("Ben")]);
    const { gameId, sides } = await as(ann).makeGame({ isStarted: true });
    await using bensPage = await browser.newPage();
    const bensGame = bensPage.locator("#main-content");

    await annsPage.goto("/en/games");
    await signIn(annsPage, ann);
    await openLive(annsPage, `/en/game/${gameId}`, GameEventsDocument);

    await bensPage.goto("/en/games");
    await signIn(bensPage, ben);
    const { starts } = await openLive(bensPage, `/en/game/${gameId}`, GameEventsDocument);
    await expect(bensGame.getByText(`${sides[0].name} vs ${sides[1].name}`)).toBeVisible();

    await annsPage.getByRole("button", { name: "Enter Score" }).click();
    await annsPage.getByRole("spinbutton", { name: sides[0].name }).fill("21");
    await annsPage.getByRole("spinbutton", { name: sides[1].name }).fill("17");
    await annsPage.getByRole("button", { name: "Save Score" }).click();

    await expect(bensGame.getByText("21", { exact: true })).toBeVisible();
    await expect(bensGame.getByText("17", { exact: true })).toBeVisible();
    expect(starts(), "the score should come as an event, not with a new start").toBe(1);
  },
);
