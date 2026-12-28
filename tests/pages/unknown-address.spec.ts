import type { Page } from "@playwright/test";
import { appBar } from "../fixtures/app-bar";
import { waitUntilLive } from "../fixtures/live-control";
import { test, expect } from "../fixtures/test-fixtures";

function hydrationErrors(page: Page) {
  const errors: string[] = [];
  const keep = (text: string) => {
    if (/hydrat/i.test(text)) errors.push(text);
  };
  page.on("console", (message) => {
    if (message.type() === "error") keep(message.text());
  });
  page.on("pageerror", ({ message }) => keep(message));
  return errors;
}

test.describe("An address the app does not know", () => {
  for (const { name, address, hasAppBar } of [
    { name: "under a known language", address: "/en/nowhere", hasAppBar: true },
    { name: "without a language", address: "/nowhere/at/all", hasAppBar: true },
    { name: "with a percent sign in it", address: "/en/100%", hasAppBar: true },
    { name: "that looks like a file", address: "/foo.bar/nowhere", hasAppBar: false },
  ]) {
    test(`${name} says so on one page that works`, async ({ unauthenticatedPage: page }) => {
      const errors = hydrationErrors(page);

      const response = await page.goto(address);

      expect(response?.status()).toBe(404);
      const main = page.getByRole("main");
      await expect(main.getByText("Page not found")).toBeVisible();
      await waitUntilLive(main.getByRole("link", { name: "Return Home" }));
      expect(errors).toEqual([]);
      await expect(appBar(page)).toHaveCount(hasAppBar ? 1 : 0);
    });
  }
});
