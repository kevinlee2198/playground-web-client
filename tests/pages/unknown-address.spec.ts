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
  for (const { name, address } of [
    { name: "under a known language", address: "/en/nowhere" },
    { name: "without a language", address: "/nowhere/at/all" },
    { name: "with a percent sign in it", address: "/en/100%" },
    { name: "that looks like a file", address: "/foo.bar" },
    { name: "with a percent sign after a dot", address: "/foo.bar/100%.x" },
  ]) {
    test(`${name} says so on one page that works`, async ({ unauthenticatedPage: page }) => {
      const errors = hydrationErrors(page);

      const response = await page.goto(address);

      expect(response?.status()).toBe(404);
      expect(await response?.text()).toContain("<title>Page not found | Playground</title>");
      const main = page.getByRole("main");
      await expect(main.getByText("Page not found")).toBeVisible();
      await waitUntilLive(main.getByRole("link", { name: "Return Home" }));
      expect(errors).toEqual([]);
      await expect(appBar(page)).toHaveCount(1);
      await expect(page).toHaveTitle("Page not found | Playground");
    });
  }

  for (const address of ["/api", "/api/nowhere", "/api/100%", "/api/auth/100%"]) {
    test(`${address} gets a short answer instead of a page`, async ({ request }) => {
      const response = await request.get(address);

      expect(response.status()).toBe(404);
      expect(await response.text()).toBe("Not Found");
    });
  }
});
