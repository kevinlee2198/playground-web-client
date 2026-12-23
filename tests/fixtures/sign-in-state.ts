import type { Page } from "@playwright/test";
import { expect } from "./test-fixtures";

export async function expectSignInState(page: Page, address: string) {
  const main = page.locator("#main-content");
  await expect(main.getByRole("heading", { level: 1, name: "Sign in to see this." })).toBeVisible();
  await expect(main.getByRole("button", { name: "Sign In" })).toHaveCount(1);
  await expect(page).toHaveURL(({ pathname }) => pathname === address);
}

export async function openWithoutSession(page: Page, address: string) {
  const response = await page.goto(address);
  expect(response?.status()).toBe(200);
  await expectSignInState(page, address);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
}
