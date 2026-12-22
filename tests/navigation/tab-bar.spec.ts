import { test, expect } from "../fixtures/test-fixtures";
import { answerFeed, answerPublicHome } from "../fixtures/game-list-answers";

test.describe("Tab Bar", () => {
  test("[CRITICAL] unauthenticated: tab bar NOT visible", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByRole("link", { name: "Feed" }),
    ).not.toBeVisible();
  });

  test("[CRITICAL] authenticated: shows all tabs", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("link", { name: "Feed" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: "Games" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: "Messages" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: "Profile" }),
    ).toBeVisible();
  });

  test("authenticated: each tab links to correct route", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("link", { name: "Feed" }),
    ).toHaveAttribute("href", /\/en\/?$/);
    await expect(
      authenticatedPage.getByRole("link", { name: "Games" }),
    ).toHaveAttribute("href", /\/games/);
    await expect(
      authenticatedPage.getByRole("link", { name: "Messages" }),
    ).toHaveAttribute("href", /\/chat/);
    await expect(
      authenticatedPage.getByRole("link", { name: "Profile" }),
    ).toHaveAttribute("href", /\/user\/testuser/, { timeout: 5000 });
  });

  test("authenticated: active tab is visually highlighted", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const feedTab = authenticatedPage.getByRole("link", { name: "Feed" });
    await expect(feedTab).toBeVisible();
    await expect(feedTab).toHaveAttribute("aria-current", "page");
  });

  test("authenticated: shows before the session arrives and does not move the page", async ({
    authenticatedPage,
  }) => {
    const sessionHeldBack = Promise.withResolvers<void>();
    await authenticatedPage.route("**/api/auth/get-session", async (route) => {
      await sessionHeldBack.promise;
      await route.continue();
    });

    const sessionRequest = authenticatedPage.waitForRequest(
      "**/api/auth/get-session",
    );
    await authenticatedPage.goto("/en/resource/about");
    await sessionRequest;

    await expect(
      authenticatedPage.getByRole("navigation", { name: "Main navigation" }),
    ).toBeVisible();
    const main = authenticatedPage.locator("#main-content");
    const before = await main.boundingBox();

    sessionHeldBack.resolve();
    await expect(
      authenticatedPage.locator('nav a[href="/en/game"]'),
    ).toBeVisible();

    expect((await main.boundingBox())?.y).toBe(before?.y);
  });
});
