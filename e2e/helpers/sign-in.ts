import { expect, type Page } from "@playwright/test";
import { accountMenu, signInInTheBar } from "../../tests/fixtures/app-bar";
import type { Person } from "./people";

export async function askForPassword(page: Page) {
  await signInInTheBar(page).click();
  const username = page.locator('input[name="username"]');
  const password = page.locator('input[name="password"]');
  await expect(username).toBeVisible();
  await expect(password).toBeVisible();
  return { username, password };
}

export async function signIn(page: Page, person: Person) {
  const { username, password } = await askForPassword(page);
  await username.fill(person.username);
  await password.fill(person.password);
  await password.press("Enter");
  await expect(accountMenu(page)).toBeVisible();
}
