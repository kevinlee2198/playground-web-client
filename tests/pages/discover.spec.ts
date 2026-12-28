import { test, expect } from "../fixtures/test-fixtures";
import { authCookieDefaults, forgeSessionDataCookie } from "../fixtures/auth.fixture";
import { answer } from "../fixtures/graphql-mock";
import { emptyConnection } from "../fixtures/mock-data/connection";
import { mockGameCard, mockGameList } from "../fixtures/mock-data/game-cards";
import { milesToMeters } from "@/lib/location-detection";
import { GamesDocument } from "@/app/api/read/games/games.generated";
import { NotificationsDocument } from "@/app/api/read/notifications/notifications.generated";
import { answerGames } from "../fixtures/game-list-answers";
import { waitUntilLive } from "../fixtures/live-control";

test.describe("Discover Feed", () => {
  test.describe("Public Home Page (unauthenticated)", () => {
    test("[CRITICAL] renders hero tagline heading", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerGames(next);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByRole("heading", { name: "Where Friends Come to Play" }),
      ).toBeVisible();
    });

    test("renders game cards from public feed", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerGames(next);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByText("Test City, TS").first(),
      ).toBeVisible();
    });

    test("shows empty state when no games", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerGames(next, []);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByText(/no.*game/i),
      ).toBeVisible();
    });

    test("renders location indicator", async ({ unauthenticatedPage, next }) => {
      answerGames(next);
      await unauthenticatedPage.goto("/en");
      await expect(
        unauthenticatedPage.getByText(/games everywhere|finding your location/i),
      ).toBeVisible();
    });

    test("shows location name when lat/lng/loc params provided", async ({
      unauthenticatedPage,
      next,
    }) => {
      answerGames(next);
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
      answerGames(next);
      await authenticatedPage.goto("/en/games?tab=discover");
      await expect(
        authenticatedPage.getByRole("tab", { name: /discover/i }),
      ).toBeVisible();
    });

    test("renders game cards on Discover tab", async ({
      authenticatedPage,
      next,
    }) => {
      answerGames(next);
      await authenticatedPage.goto("/en/games?tab=discover");
      await expect(
        authenticatedPage.getByText("Test City, TS").first(),
      ).toBeVisible();
    });

    test("renders location indicator on Discover tab", async ({
      authenticatedPage,
      next,
    }) => {
      answerGames(next);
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
        answer(GamesDocument, async ({ input, after }) => {
          const list = listFor(input.gameStatuses);
          if (after) {
            if (list === "all") await release.promise;
            return { data: { games: mockGameList([mockGameCard({ id: `${list}-2` })]) } };
          }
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

    test("All and Final show a game by when it was last played, not by when it began", async ({
      authenticatedPage: page,
      next,
    }) => {
      next.onFetch(
        answer(GamesDocument, ({ input }) => {
          const list = input.gameStatuses ? "final" : "all";
          const isByLastPlayed = input.activeAfter && !input.startAfter;
          return {
            data: {
              games: mockGameList(isByLastPlayed ? [mockGameCard({ id: `${list}-1` })] : []),
            },
          };
        }),
      );
      const card = (id: string) => page.locator(`main a[href$='/game/${id}']`);

      await page.goto("/en/games?tab=discover&lat=30.27&lng=-97.74&loc=Austin");
      await expect(card("all-1")).toBeVisible();

      await page.getByRole("button", { name: "Final", exact: true }).click();
      await expect(card("final-1")).toBeVisible();
    });

    test("choosing a distance, a sport or a status keeps the reader's place", async ({
      authenticatedPage: page,
      next,
    }) => {
      next.onFetch(
        answer(GamesDocument, ({ input }) => {
          const { nearLocation, sportType, gameStatuses } = input;
          const isNear = nearLocation && nearLocation.radiusMeters < milesToMeters(25);
          const list = [isNear ? "near" : "far", sportType, gameStatuses].filter(Boolean).join("-");
          return {
            data: {
              games: mockGameList(
                Array.from({ length: 10 }, (_, i) => mockGameCard({ id: `${list}-${i}` })),
              ),
            },
          };
        }),
      );
      await page.setViewportSize({ width: 390, height: 480 });
      await page.goto("/en/games?tab=discover&lat=30.27&lng=-97.74&loc=Austin&radius=25");
      await waitUntilLive(page.getByRole("button", { name: "10 mi" }));

      for (const { choice, list } of [
        { choice: "10 mi", list: "near" },
        { choice: "Tennis", list: "near-TENNIS" },
        { choice: "Live", list: "near-TENNIS-IN_PROGRESS" },
      ]) {
        const control = page.getByRole("button", { name: choice, exact: true });
        const placeOnScreen = () =>
          control.evaluate((element) => element.getBoundingClientRect().top);
        await control.evaluate((element) => element.scrollIntoView({ block: "center" }));
        const place = await placeOnScreen();
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

        await control.click({ scroll: "none" });

        await expect(page.locator(`main a[href$='/game/${list}-0']`)).toBeAttached();
        expect(Math.abs((await placeOnScreen()) - place)).toBeLessThan(1);
      }
    });

    test("opening the bell with cookies about to lapse leaves the loaded games in place", async ({
      authenticatedPage,
      context,
      next,
    }) => {
      let firstPageReads = 0;
      next.onFetch(
        answer(GamesDocument, ({ after }) => {
          if (after) return { data: { games: mockGameList([mockGameCard({ id: "all-2" })]) } };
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

    test("each tab beside Discover has a name of its own", async ({
      authenticatedPage,
      next,
    }) => {
      answerGames(next);
      await authenticatedPage.goto("/en/games?tab=my");
      await expect(authenticatedPage.getByRole("tab")).toHaveText([
        "Discover",
        "Browse",
        "All Games",
        "My Games",
      ]);
    });

    test("loads more of my games, and only mine", async ({ authenticatedPage, next }) => {
      next.onFetch(
        answer(GamesDocument, ({ input, after }, headers) => {
          const isNextPage =
            input.myGames && after === "after-mine-1" && headers.has("authorization");
          return {
            data: {
              games: isNextPage
                ? mockGameList([mockGameCard({ id: "mine-2" })])
                : {
                    ...mockGameList([mockGameCard({ id: "mine-1" })]),
                    pageInfo: { hasNextPage: true, endCursor: "after-mine-1" },
                  },
            },
          };
        }),
      );

      await authenticatedPage.goto("/en/games?tab=my&myGames=true");

      await expect(authenticatedPage.locator("main a[href$='/game/mine-2']")).toBeVisible();
    });
  });
});
