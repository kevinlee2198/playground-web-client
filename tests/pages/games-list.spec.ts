import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import {
  calendarDayDaysAgo,
  mockEmptyGamesResponse,
  mockGame,
  mockGamesListResponse,
  mockLoggedGame,
} from "../fixtures/mock-data/games";

test.describe("Games List Page", () => {
  test("[CRITICAL] unauthenticated: redirects to /", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/games");
    await expect(unauthenticatedPage).toHaveURL(/\/en\/?$/);
  });

  test("[CRITICAL] authenticated: renders Games heading", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Games" }),
    ).toBeVisible();
  });

  test("authenticated: Create Game button links to /game", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/games");
    const btn = authenticatedPage.getByRole("link", { name: "Create Game" });
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute("href", /\/game$/);
  });

  test("authenticated: game cards render with mock data", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByText("Test City, TS").first(),
    ).toBeVisible();
  });

  test("authenticated: empty state when no games", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(withMeGuard(mockEmptyGamesResponse));
    await authenticatedPage.goto("/en/games");
    await expect(authenticatedPage.getByText(/no.*game/i)).toBeVisible();
  });

  test("authenticated: cancelled game card shows Cancelled status", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      withMeGuard(() =>
        mockGamesListResponse([mockGame({ gameStatus: "CANCELLED" })]),
      ),
    );
    await authenticatedPage.goto("/en/games");
    await expect(authenticatedPage.getByLabel("Game cancelled")).toBeVisible();
  });

  test("authenticated: a logged date-only card shows its day without relative wording", async ({
    authenticatedPage,
    msw,
  }) => {
    const day = calendarDayDaysAgo(1);
    const game = mockLoggedGame({ startDay: day, startDate: `${day}T06:00:00Z` });
    const expected = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${day}T00:00:00Z`));
    msw.use(withMeGuard(() => mockGamesListResponse([game])));
    await authenticatedPage.goto("/en/games");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(expected);
    await expect(card).not.toContainText(/ago|just now/i);
  });

  test("authenticated: a logged card without a score shows the matchup, not 0–0", async ({
    authenticatedPage,
    msw,
  }) => {
    const day = calendarDayDaysAgo(1);
    const game = mockLoggedGame({ startDay: day, startDate: `${day}T06:00:00Z` });
    msw.use(withMeGuard(() => mockGamesListResponse([game])));
    await authenticatedPage.goto("/en/games");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card).toContainText("Alice Example vs Bob Example");
  });

  test("authenticated: sort dropdown is visible", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage
        .getByRole("combobox")
        .or(authenticatedPage.getByRole("button", { name: /sort/i }))
        .first(),
    ).toBeVisible();
  });

  test("authenticated: filter sidebar visible on desktop", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByText(/sport type|filter/i).first(),
    ).toBeVisible();
  });
});
