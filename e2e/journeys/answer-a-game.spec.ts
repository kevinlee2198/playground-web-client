import { expect, test, type Page } from "@playwright/test";
import { as } from "../helpers/data";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

const question = (page: Page) => page.getByRole("region", { name: "Are you in?" });

test("two people and one place", async ({ page: bensPage, browser }) => {
  const [ann, ben, cat] = await Promise.all([
    makePerson("Ann"),
    makePerson("Ben"),
    makePerson("Cat"),
  ]);
  const { gameId } = await as(ann).makeGame({
    localStart: new Date(Date.now() + TWO_DAYS_MS).toISOString().slice(0, 16),
    places: 2,
  });
  await using catsPage = await browser.newPage();

  await bensPage.goto(`/en/game/${gameId}`);
  await signIn(bensPage, ben);
  await expect(question(bensPage).getByText("1 of 2 in")).toBeVisible();
  await question(bensPage).getByRole("button", { name: "I'm in" }).click();
  await expect(question(bensPage).getByText("Full: 2 of 2")).toBeVisible();

  await catsPage.goto(`/en/game/${gameId}`);
  await signIn(catsPage, cat);
  await question(catsPage).getByRole("button", { name: "Join the waiting list" }).click();
  await expect(question(catsPage).getByText("You're 1st in line.")).toBeVisible();

  await bensPage.reload();
  await question(bensPage).getByRole("button", { name: "Can't make it" }).click();
  const giveUp = bensPage.getByRole("alertdialog", { name: "Give up your place?" });
  await expect(giveUp).toContainText("1 person is waiting.");
  await giveUp.getByRole("button", { name: "Can't make it" }).click();
  await expect(giveUp).toHaveCount(0);

  await expect(question(catsPage).getByRole("button", { name: "I'm in" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
