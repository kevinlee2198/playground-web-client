import { test, expect } from "../fixtures/test-fixtures";
import { DiscoverGamesDocument } from "@/app/[locale]/games/games-page.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { answer } from "../fixtures/graphql-mock";
import { mockGameList } from "../fixtures/mock-data/game-cards";

test.describe("Discover Feed — browser geolocation", () => {
  test("browser-detected location updates URL, refetches with nearLocation, and shows 'Games near you'", async ({
    authenticatedPage,
    context,
    next,
  }) => {
    const inputs: GameFilterInput[] = [];
    next.onFetch(
      answer(DiscoverGamesDocument, ({ input }) => {
        inputs.push(input);
        return { data: { games: mockGameList() } };
      }),
    );

    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 30.2672, longitude: -97.7431 });

    await authenticatedPage.goto("/en/games?tab=discover");

    await authenticatedPage.waitForURL(/lat=.+lng=/);
    await authenticatedPage.waitForLoadState("networkidle");

    expect(authenticatedPage.url()).toMatch(/lat=30\./);
    expect(authenticatedPage.url()).toMatch(/lng=-97\./);
    expect(authenticatedPage.url()).not.toMatch(/[?&]loc=/);

    expect(inputs.at(-1)?.nearLocation).toEqual({
      latitude: 30.2672,
      longitude: -97.7431,
      radiusMeters: 25 * 1609.344,
    });

    const indicator = authenticatedPage
      .locator("text=/Games (everywhere|near)/")
      .first();
    await expect(indicator).toHaveText("Games near you");
    await expect(indicator).not.toHaveText(/Games everywhere/);

    await expect(
      authenticatedPage.getByRole("button", { name: /change/i }),
    ).toBeVisible();
  });
});
