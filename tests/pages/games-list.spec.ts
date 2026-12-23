import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import { expectSignInState, openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";
import { answerGames } from "../fixtures/game-list-answers";
import { mockGameCard, mockRecentDateOnlyGame } from "../fixtures/mock-data/game-cards";

test.describe("Games List Page", () => {
  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/games");
  });

  test("coming here after the session has ended asks to sign in, with the focus on the title", async ({
    authenticatedPage,
    context,
  }) => {
    await authenticatedPage.goto("/en/game");
    const back = authenticatedPage.getByRole("button", { name: "Back to games" });
    await expect(back).toBeVisible();
    await authenticatedPage.waitForLoadState("networkidle");
    await context.clearCookies();

    await back.focus();
    await back.press("Enter");

    await expectSignInState(authenticatedPage, "/en/games");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Sign in to see this." }),
    ).toBeFocused();
  });

  test("[CRITICAL] authenticated: renders Games heading", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next);
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Games" }),
    ).toBeVisible();
  });

  test("authenticated: Create Game button links to /game", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next);
    await authenticatedPage.goto("/en/games");
    const btn = authenticatedPage
      .locator("#main-content")
      .getByRole("link", { name: "Create Game" });
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute("href", /\/game$/);
  });

  test("authenticated: game cards render with mock data", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next);
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByText("Test City, TS").first(),
    ).toBeVisible();
  });

  test("authenticated: empty state when no games", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next, []);
    await authenticatedPage.goto("/en/games");
    await expect(authenticatedPage.getByText(/no.*game/i)).toBeVisible();
  });

  test("authenticated: cancelled game card shows Cancelled status", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next, [mockGameCard({ gameStatus: "CANCELLED" })]);
    await authenticatedPage.goto("/en/games");
    await expect(authenticatedPage.getByLabel("Game cancelled")).toBeVisible();
  });

  test("authenticated: a logged date-only card shows its day without relative wording", async ({
    authenticatedPage,
    next,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    answerGames(next, [game]);
    await authenticatedPage.goto("/en/games");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(cardDate);
    await expect(card).not.toContainText(/ago|just now/i);
  });

  test("authenticated: a logged card without a score shows the matchup, not 0–0", async ({
    authenticatedPage,
    next,
  }) => {
    const { game } = mockRecentDateOnlyGame();
    answerGames(next, [game]);
    await authenticatedPage.goto("/en/games");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card).toContainText("Alice Example vs Bob Example");
  });

  test("authenticated: a game of a sport the app does not know leaves the others in the list", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next, [
      mockGameCard({
        id: "game-cricket",
        sportType: "CRICKET" as SportType,
        metadata: { __typename: "CricketGameMetadata" } as unknown as GameMetadataFragment,
      }),
      mockGameCard(),
    ]);
    await authenticatedPage.goto("/en/games");
    const unknown = authenticatedPage.locator("main a[href$='/game/game-cricket']");
    await expect(unknown).toContainText("Game Details");
    await expect(unknown).not.toContainText("CRICKET");
    await expect(authenticatedPage.locator("main a[href$='/game/game-1']")).toContainText(
      "Basketball · 5v5",
    );
  });

  test("authenticated: sort dropdown is visible", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next);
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
    next,
  }) => {
    answerGames(next);
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByText(/sport type|filter/i).first(),
    ).toBeVisible();
  });
});
