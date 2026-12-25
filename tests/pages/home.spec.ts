import { test, expect } from "../fixtures/test-fixtures";
import { FeedGamesDocument } from "@/app/api/read/feed-games/feed-games.generated";
import { answerFeed, answerPublicHome } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { mockGameCard, mockGameList, mockRecentDateOnlyGame } from "../fixtures/mock-data/game-cards";

test.describe("Home / Feed Page", () => {
  test("[CRITICAL] unauthenticated: renders without error", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en");
    await expect(unauthenticatedPage.locator("body")).toBeVisible();
  });

  test("[CRITICAL] authenticated: renders feed title", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Activity Feed" }),
    ).toBeVisible();
  });

  test("authenticated: feed displays game cards", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByText("Test City, TS").first(),
    ).toBeVisible();
  });

  test("authenticated: empty feed shows empty state", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next, []);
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
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const gameLink = authenticatedPage
      .locator("main a[href*='/game/']")
      .first();
    await expect(gameLink).toBeVisible();
    await expect(gameLink).toHaveAttribute("href", /\/game\//);
  });

  test("authenticated: loads more of the feed", async ({ authenticatedPage, next }) => {
    next.onFetch(
      answer(FeedGamesDocument, ({ after }, headers) => {
        const isNextPage = after === "after-feed-1" && headers.has("authorization");
        return {
          data: {
            followingActivityFeed: isNextPage
              ? mockGameList([mockGameCard({ id: "feed-2" })])
              : {
                  ...mockGameList([mockGameCard({ id: "feed-1" })]),
                  pageInfo: { hasNextPage: true, endCursor: "after-feed-1" },
                },
          },
        };
      }),
    );

    await authenticatedPage.goto("/en");

    await expect(authenticatedPage.locator("main a[href$='/game/feed-2']")).toBeVisible();
  });

  test("authenticated: a logged date-only feed card shows its day without relative wording", async ({
    authenticatedPage,
    next,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    answerFeed(next, [game]);
    await authenticatedPage.goto("/en");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(cardDate);
    await expect(card).not.toContainText(/ago|just now/i);
  });
});
