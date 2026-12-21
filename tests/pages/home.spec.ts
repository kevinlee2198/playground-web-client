import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import { mockEmptyFeedResponse, mockFeedResponse } from "../fixtures/mock-data/feed";
import { mockRecentDateOnlyGame } from "../fixtures/mock-data/games";

test.describe("Home / Feed Page", () => {
  test("[CRITICAL] unauthenticated: renders without error", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en");
    await expect(unauthenticatedPage.locator("body")).toBeVisible();
  });

  test("[CRITICAL] authenticated: renders feed title", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Activity Feed" }),
    ).toBeVisible();
  });

  test("authenticated: feed displays game cards", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByText("Test City, TS").first(),
    ).toBeVisible();
  });

  test("authenticated: empty feed shows empty state", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(withMeGuard(mockEmptyFeedResponse));
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("link", { name: /create a game/i }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: /find people/i }),
    ).toBeVisible();
  });

  test("authenticated: feed game card links to game detail", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en");
    const gameLink = authenticatedPage
      .locator("main a[href*='/game/']")
      .first();
    await expect(gameLink).toBeVisible();
    await expect(gameLink).toHaveAttribute("href", /\/game\//);
  });

  test("authenticated: a logged date-only feed card shows its day without relative wording", async ({
    authenticatedPage,
    next,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    next.onFetch(withMeGuard(() => mockFeedResponse([game])));
    await authenticatedPage.goto("/en");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(cardDate);
    await expect(card).not.toContainText(/ago|just now/i);
  });
});
