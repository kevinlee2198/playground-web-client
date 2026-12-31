import type { Page } from "@playwright/test";
import { expect } from "./test-fixtures";

export const NOT_AVAILABLE =
  "This page is not available. It may be private, or the link is wrong.";

export async function expectSignInState(
  page: Page,
  address: string,
  title = "Sign in to see this.",
) {
  const main = page.locator("#main-content");
  await expect(main.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(main.getByRole("button", { name: "Sign In" })).toHaveCount(1);
  await expect(page).toHaveURL(({ pathname }) => pathname === address);
}

export async function openWithoutSession(page: Page, address: string, title?: string) {
  const response = await page.goto(address);
  expect(response?.status()).toBe(200);
  await expectSignInState(page, address, title);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
}
