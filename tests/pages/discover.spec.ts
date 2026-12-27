import { test, expect } from "../fixtures/test-fixtures";
import { authCookieDefaults, forgeSessionDataCookie } from "../fixtures/auth.fixture";
import { answer } from "../fixtures/graphql-mock";
import { emptyConnection } from "../fixtures/mock-data/connection";
import { mockGameCard, mockGameList } from "../fixtures/mock-data/game-cards";
import { MoreDiscoverGamesDocument } from "@/app/api/read/discover-games/discover-games.generated";
import { MoreMyGamesDocument } from "@/app/api/read/my-games/my-games.generated";
import { NotificationsDocument } from "@/app/api/read/notifications/notifications.generated";
import {
  DiscoverGamesDocument,
  FilteredGamesDocument,
} from "@/app/[locale]/games/games-page.generated";
import { answerDiscover, answerGames, answerPublicHome } from "../fixtures/game-list-answers";

test.describe("Discover Feed", () => {
  test.describe("Public Home Page (unauthenticated)", () => {
    test("[CRITICAL] renders hero tagline heading", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerPublicHome(next);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByRole("heading", { name: "Where Friends Come to Play" }),
      ).toBeVisible();
    });

    test("renders game cards from public feed", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerPublicHome(next);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByText("Test City, TS").first(),
      ).toBeVisible();
    });

    test("shows empty state when no games", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerPublicHome(next, []);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByText(/no.*game/i),
      ).toBeVisible();
    });

    test("renders location indicator", async ({ unauthenticatedPage, next }) => {
      answerPublicHome(next);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByText(/games everywhere|finding your location/i),
      ).toBeVisible();
    });

    test("shows location name when lat/lng/loc params provided", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerPublicHome(next);
      await unauthenticatedPage.goto("/en?lat=30.27&lng=-97.74&loc=Austin%2C+TX");
      await expect(
        unauthenticatedPage.getByText("Austin, TX"),
      ).toBeVisible();
    });
  });

  test.describe("Games Page Discover Tab (authenticated)", () => {
    test("[CRITICAL] renders Discover tab", async ({
      authenticatedPage,
      next,
    }) => {
      answerDiscover(next);
      await authenticatedPage.goto("/en/games?tab=discover");
      await expect(
        authenticatedPage.getByRole("tab", { name: /discover/i }),
      ).toBeVisible();
    });

    test("renders game cards on Discover tab", async ({
      authenticatedPage,
      next,
    }) => {
      answerDiscover(next);
      await authenticatedPage.goto("/en/games?tab=discover");
      await expect(
        authenticatedPage.getByText("Test City, TS").first(),
      ).toBeVisible();
    });

    test("renders location indicator on Discover tab", async ({
      authenticatedPage,
      next,
    }) => {
      answerDiscover(next);
      await authenticatedPage.goto("/en/games?tab=discover");
      await expect(
        authenticatedPage.getByText(/games everywhere|finding your location/i),
      ).toBeVisible();
    });

    test("a filter chosen while more games are loading shows its list at once", async ({
      authenticatedPage,
      next,
    }) => {
      const release = Promise.withResolvers<void>();
      const listFor = (statuses: unknown) => (statuses ? "live" : "all");
      next.onFetch(
        answer(DiscoverGamesDocument, ({ input }) => {
          const list = listFor(input.gameStatuses);
          return {
            data: {
              games: {
                ...mockGameList([mockGameCard({ id: `${list}-1` })]),
                pageInfo: { hasNextPage: true, endCursor: `after-${list}-1` },
              },
            },
          };
        }),
      );
      next.onFetch(
        answer(MoreDiscoverGamesDocument, async ({ input }) => {
          const list = listFor(input.gameStatuses);
          if (list === "all") await release.promise;
          return { data: { games: mockGameList([mockGameCard({ id: `${list}-2` })]) } };
        }),
      );
      const lateAnswer = authenticatedPage.waitForResponse((response) => {
        const { pathname, searchParams } = new URL(response.url());
        return (
          pathname === "/api/read/discover-games" &&
          !searchParams.get("variables")?.includes("gameStatuses")
        );
      });
      const cards = authenticatedPage.locator("main a[href*='/game/']");
      const card = (id: string) => authenticatedPage.locator(`main a[href$='/game/${id}']`);
      const live = authenticatedPage.getByRole("button", { name: "Live", exact: true });

      await authenticatedPage.goto("/en/games?tab=discover&lat=30.27&lng=-97.74&loc=Austin");
      await expect(card("all-1")).toBeVisible();
      await expect(
        authenticatedPage.locator("main").getByRole("status").getByText("Loading…"),
      ).toBeAttached();

      await live.click();

      await expect(card("live-1")).toBeVisible();
      await expect(card("live-2")).toBeVisible();
      await expect(cards).toHaveCount(2);
      await expect(live).toHaveAttribute("aria-pressed", "true");
      await expect(authenticatedPage).toHaveURL(/gameStatus=IN_PROGRESS/);

      release.resolve();
      await (await lateAnswer).finished();
    });

    test("opening the bell with cookies about to lapse leaves the loaded games in place", async ({
      authenticatedPage,
      context,
      next,
    }) => {
      let firstPageReads = 0;
      next.onFetch(
        answer(DiscoverGamesDocument, () => {
          firstPageReads += 1;
          return {
            data: {
              games: {
                ...mockGameList([mockGameCard({ id: "all-1" })]),
                pageInfo: { hasNextPage: true, endCursor: "after-all-1" },
              },
            },
          };
        }),
      );
      next.onFetch(
        answer(MoreDiscoverGamesDocument, () => ({
          data: { games: mockGameList([mockGameCard({ id: "all-2" })]) },
        })),
      );
      next.onFetch(
        answer(NotificationsDocument, () => ({ data: { notifications: emptyConnection() } })),
      );
      const card = (id: string) => authenticatedPage.locator(`main a[href$='/game/${id}']`);
      const sessionDataExpiry = async () =>
        (await context.cookies()).find(({ name }) => name === "better-auth.session_data")
          ?.expires ?? 0;

      await authenticatedPage.goto("/en/games?tab=discover&lat=30.27&lng=-97.74&loc=Austin");
      await expect(card("all-2")).toBeVisible();
      await authenticatedPage.waitForLoadState("networkidle");
      await context.addCookies([
        {
          ...authCookieDefaults,
          name: "better-auth.session_data",
          value: await forgeSessionDataCookie(3 * 60),
        },
      ]);

      const renewal = authenticatedPage.waitForResponse(async (response) =>
        ((await response.headerValue("set-cookie")) ?? "").includes("better-auth.session_data="),
      );
      await authenticatedPage.getByRole("button", { name: "Notifications" }).click();
      await (await renewal).finished();
      await expect
        .poll(sessionDataExpiry)
        .toBeGreaterThan(Date.now() / 1000 + 55 * 60);
      await authenticatedPage.waitForLoadState("networkidle");

      expect(firstPageReads).toBe(1);
      await expect(card("all-1")).toBeVisible();
      await expect(card("all-2")).toBeVisible();
    });

    test("My Games tab is also accessible", async ({
      authenticatedPage,
      next,
    }) => {
      answerGames(next);
      await authenticatedPage.goto("/en/games?tab=my");
      await expect(
        authenticatedPage.getByRole("tab", { name: /my games/i }).first(),
      ).toBeVisible();
    });

    test("loads more of my games, and only mine", async ({ authenticatedPage, next }) => {
      next.onFetch(
        answer(FilteredGamesDocument, () => ({
          data: {
            games: {
              ...mockGameList([mockGameCard({ id: "mine-1" })]),
              pageInfo: { hasNextPage: true, endCursor: "after-mine-1" },
            },
          },
        })),
      );
      next.onFetch(
        answer(MoreMyGamesDocument, ({ input, after }, headers) => ({
          data: {
            games: mockGameList(
              input.myGames && after === "after-mine-1" && headers.has("authorization")
                ? [mockGameCard({ id: "mine-2" })]
                : [],
            ),
          },
        })),
      );

      await authenticatedPage.goto("/en/games?tab=my&myGames=true");

      await expect(authenticatedPage.locator("main a[href$='/game/mine-2']")).toBeVisible();
    });
  });
});
