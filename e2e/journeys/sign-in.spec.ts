import { expect, test } from "@playwright/test";
import { enterBirthDate } from "../../tests/fixtures/account-answers";
import { accountMenu, signInInTheBar } from "../../tests/fixtures/app-bar";
import { makePerson } from "../helpers/people";
import { askForPassword, signIn } from "../helpers/sign-in";

test(
  "a new person signs in, enters her birth date, sees her profile, signs out, and is asked for her password again",
  { tag: "@engines" },
  async ({ page }) => {
    const person = await makePerson("Ann", { hasAccount: false });
    const main = page.locator("#main-content");

    await page.goto("/en/games");
    await expect(main.getByRole("heading", { name: "Sign in to see this." })).toBeVisible();

    await signIn(page, person);
    await expect(main.getByRole("heading", { name: "When were you born?" })).toBeVisible();
    await enterBirthDate(page, "March", "3", "1990");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL("/en/games");
    await expect(main.getByRole("heading", { name: "Games", level: 1 })).toBeVisible();

    await accountMenu(page).click();
    await page.getByRole("menuitem", { name: "View Profile" }).click();
    await expect(main.getByRole("heading", { name: person.username, level: 1 })).toBeVisible();

    await accountMenu(page).click();
    await page.getByRole("menuitem", { name: "Sign Out" }).click();
    await expect(page).toHaveURL("/en");
    await expect(signInInTheBar(page)).toBeVisible();

    await askForPassword(page);
  },
);
