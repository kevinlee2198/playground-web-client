import type { Page } from "@playwright/test";

export function settingsNav(page: Page) {
  return page.locator('nav[aria-label="Settings"]');
}
