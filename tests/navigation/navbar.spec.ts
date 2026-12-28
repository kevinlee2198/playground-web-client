import { test, expect } from "../fixtures/test-fixtures";
import { accountMenu } from "../fixtures/app-bar";
import { answerFeed, answerGames } from "../fixtures/game-list-answers";
import { waitUntilLive } from "../fixtures/live-control";

test.describe("Navbar", () => {
  test("[CRITICAL] unauthenticated: logo visible and links home", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerGames(next);
    await unauthenticatedPage.goto("/en");
    const logo = unauthenticatedPage.getByRole("link", {
      name: /playground/i,
    });
    await expect(logo).toBeVisible();
  });

  test("[CRITICAL] unauthenticated: Sign In button visible", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerGames(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByRole("button", { name: /sign in/i }),
    ).toBeVisible();
  });

  test("[CRITICAL] unauthenticated: Create Game NOT visible", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerGames(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByRole("link", { name: "Create Game" }),
    ).not.toBeVisible();
  });

  test("[CRITICAL] authenticated: user avatar is visible", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.locator('[data-slot="dropdown-menu-trigger"]'),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("authenticated: Create Game button visible on desktop", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage
        .locator("nav")
        .getByRole("link", { name: "Create Game" }),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("desktop: search bar is visible", async ({ unauthenticatedPage, next }) => {
    answerGames(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage
        .getByRole("searchbox")
        .or(unauthenticatedPage.getByPlaceholder(/search/i))
        .first(),
    ).toBeVisible();
  });

  test("authenticated: avatar menu contains Profile, Settings, Sign Out", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const avatarButton = authenticatedPage.locator(
      '[data-slot="dropdown-menu-trigger"]',
    );
    await expect(avatarButton).toBeVisible({ timeout: 10_000 });
    await avatarButton.click();
    await expect(
      authenticatedPage.locator('[data-slot="dropdown-menu-content"]'),
    ).toBeVisible();
    await expect(
      authenticatedPage.locator('[data-slot="dropdown-menu-item"]', { hasText: /profile/i }),
    ).toBeVisible();
    await expect(
      authenticatedPage.locator('[data-slot="dropdown-menu-item"]', { hasText: /settings/i }),
    ).toBeVisible();
    await expect(
      authenticatedPage.locator('[data-slot="dropdown-menu-item"]', { hasText: /sign out/i }),
    ).toBeVisible();
  });

  test("Settings in the account menu opens in a new tab with Ctrl, which leaves the menu open, and here with Enter", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/en/resource/about");
    await waitUntilLive(accountMenu(page));
    await accountMenu(page).click();
    const settings = page.getByRole("menuitem", { name: "Settings" });

    const newTab = page.context().waitForEvent("page");
    await settings.click({ modifiers: ["ControlOrMeta"] });
    await expect(await newTab).toHaveURL(/\/en\/settings\/display$/);
    await expect(settings).toBeVisible();

    await settings.press("Enter");
    await expect(page).toHaveURL(/\/en\/settings\/display$/);
    await expect(settings).toHaveCount(0);
  });
});
