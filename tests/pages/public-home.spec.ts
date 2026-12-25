import { expect } from "@playwright/test";
import { test } from "../fixtures/test-fixtures";
import { MoreDiscoverGamesDocument } from "@/app/api/read/discover-games/discover-games.generated";
import { HomeGamesDocument } from "@/app/[locale]/home.generated";
import { answer } from "../fixtures/graphql-mock";
import { mockGameCard, mockGameList } from "../fixtures/mock-data/game-cards";
import { answerPublicHome } from "../fixtures/game-list-answers";

test.describe("Unauthenticated Home Page", () => {
  test("[CRITICAL] shows hero tagline and description", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByText("Where Friends Come to Play"),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByText("Organize pickup games"),
    ).toBeVisible();
  });

  test("[CRITICAL] shows sport filter pills", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByRole("button", { name: "All Sports" }),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Basketball" }),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Tennis" }),
    ).toBeVisible();
  });

  test("[CRITICAL] shows status filter chips", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Upcoming" }),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Live" }),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Final" }),
    ).toBeVisible();
  });

  test("sport filter renders selected state from URL", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en?sportType=BASKETBALL");
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Basketball" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      unauthenticatedPage.getByRole("button", { name: "All Sports" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  test("status filter renders selected state from URL", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en?gameStatus=SCHEDULED");
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Upcoming" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("while the location is being found, choosing Final asks for every finished status and shows a confirmed game", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(
      answer(HomeGamesDocument, ({ input }) => ({
        data: {
          games: mockGameList(
            input.gameStatuses?.join() === "COMPLETE,FINALIZED,FORFEITED"
              ? [mockGameCard({ gameStatus: "FINALIZED" })]
              : [],
          ),
        },
      })),
    );
    await unauthenticatedPage.route("**/api/geocode/ip", () => {});
    await unauthenticatedPage.goto("/en");
    await expect(unauthenticatedPage.getByText("Finding your location…")).toBeVisible();
    const final = unauthenticatedPage.getByRole("button", { name: "Final" });
    await final.click();
    await expect(final).toHaveAttribute("aria-pressed", "true");
    await expect(unauthenticatedPage.getByRole("img", { name: "Confirmed" })).toBeVisible();
  });

  test("shows Get Started link", async ({ unauthenticatedPage, next }) => {
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByText("Get Started"),
    ).toBeVisible();
  });

  test("loads more games without a token, and says nothing about who played", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(
      answer(HomeGamesDocument, () => ({
        data: {
          games: {
            ...mockGameList(),
            pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
          },
        },
      })),
    );
    next.onFetch(
      answer(MoreDiscoverGamesDocument, ({ after }, headers) => ({
        data: {
          games: mockGameList(
            after === "cursor-1" && !headers.has("authorization")
              ? [mockGameCard({ id: "game-2" })]
              : [],
          ),
        },
      })),
    );
    await unauthenticatedPage.goto("/en");
    const secondGame = unauthenticatedPage.locator("main a[href$='/game/game-2']");
    await secondGame.scrollIntoViewIfNeeded();
    await expect(secondGame).toBeVisible();
    await expect(unauthenticatedPage.getByText("You played")).toHaveCount(0);
  });

  test("asks once for a next page that fails, and again when told to", async ({
    unauthenticatedPage,
    next,
  }) => {
    let requests = 0;
    next.onFetch(
      answer(HomeGamesDocument, () => ({
        data: {
          games: {
            ...mockGameList([mockGameCard({ id: "game-1" })]),
            pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
          },
        },
      })),
    );
    next.onFetch(
      answer(MoreDiscoverGamesDocument, () => {
        requests += 1;
        return requests === 1
          ? new Response(null, { status: 500 })
          : { data: { games: mockGameList([mockGameCard({ id: "game-2" })]) } };
      }),
    );
    await unauthenticatedPage.goto("/en");
    const retry = unauthenticatedPage.getByRole("button", { name: "Try again" });
    await retry.scrollIntoViewIfNeeded();
    await expect(unauthenticatedPage.getByText("Something went wrong")).toBeVisible();
    await unauthenticatedPage.waitForTimeout(1000);
    expect(requests).toBe(1);

    await retry.press("Enter");

    await expect(unauthenticatedPage.locator("main a[href$='/game/game-2']")).toBeVisible();
    await expect(unauthenticatedPage.locator("main a[href$='/game/game-1']")).toBeVisible();
    await expect(retry).toHaveCount(0);
    await expect(unauthenticatedPage.locator("#game-card-game-1")).toBeFocused();
    expect(requests).toBe(2);
  });
});
