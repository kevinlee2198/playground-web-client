import type { Page } from "@playwright/test";

export function joinButtonOf(page: Page, teamName: string) {
  return page
    .locator(".shadow-card")
    .filter({ hasText: teamName })
    .getByRole("button", { name: "Join Team" });
}
