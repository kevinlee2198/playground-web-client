import type { Page } from "@playwright/test";

export function appBar(page: Page) {
  return page.getByRole("navigation").first();
}

export function signInInTheBar(page: Page) {
  return appBar(page).getByRole("button", { name: "Sign In" });
}

export function accountMenu(page: Page) {
  return page.getByRole("button", { name: "Account menu" });
}
