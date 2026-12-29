import { GamesDocument } from "@/features/find-games/reads/games.generated";
import { ChosenVenueDocument } from "@/features/game-page/form/chosen-venue.generated";
import { LatestGamesAtVenueDocument, VenuePageDocument } from "@/features/venue/venue-page.generated";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockGameCard, mockGameList } from "../fixtures/mock-data/game-cards";
import { mockTeam, pointsScore } from "../fixtures/mock-data/games";
import { mockVenue } from "../fixtures/mock-data/venue";
import { letKeycloakAnswer, signIn } from "../fixtures/sign-in";
import { expectSignInState } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";
import { answerLatestGames, answerVenue, answerVenueGames } from "../fixtures/venue-answers";

const VENUE = "/en/venue/9";

function sides(nameA: string, nameB: string, scores?: [number, number]) {
  const [a, b] = scores?.map(pointsScore) ?? [null, null];
  return buildConnection([
    mockTeam({ id: `side-${nameA}`, name: nameA, score: a }),
    mockTeam({ id: `side-${nameB}`, name: nameB, score: b }),
  ]);
}

const coming = mockGameCard({ id: "game-coming", participants: sides("Reds", "Blues") });
const finished = mockGameCard({
  id: "game-finished",
  gameStatus: "FINALIZED",
  startDate: "2026-01-06T00:00:00Z",
  participants: sides("Greens", "Golds", [21, 17]),
});

test.describe("Venue Page", () => {
  test("[CRITICAL] unauthenticated: says where the venue is, and which games are there", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerVenue(next, { sports: ["BASKETBALL", "SOCCER"] });
    answerVenueGames(next, { coming: [coming], latest: [finished] });
    await page.goto(VENUE);

    const main = page.locator("#main-content");
    await expect(page).toHaveTitle("Riverside Park, Springfield | Playground");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(main.getByRole("heading", { level: 1, name: "Riverside Park" })).toBeVisible();
    await expect(main.getByText("1 River Road, Springfield, IL, 62701, US")).toBeVisible();
    await expect(main.getByRole("link", { name: "Directions" })).toBeVisible();
    await expect(main.getByRole("link", { name: /OpenStreetMap/ })).toBeVisible();
    await expect(main.getByRole("list", { name: "Sports" }).getByRole("listitem")).toHaveCount(2);

    const comingGames = main.getByRole("region", { name: "Coming Games" }).getByRole("link");
    await expect(comingGames).toHaveCount(1);
    await expect(comingGames).toHaveAttribute("href", "/en/game/game-coming");
    await expect(comingGames).toContainText("Reds vs Blues");

    const latestGames = main.getByRole("region", { name: "Latest Games" }).getByRole("link");
    await expect(latestGames).toHaveCount(1);
    await expect(latestGames).toHaveAttribute("href", "/en/game/game-finished");
    await expect(latestGames).toContainText(/Greens.*21.*Golds.*17/);
    await expect(main.getByRole("button", { name: "Load More" })).toHaveCount(0);
  });

  test("more coming games come on request, above the latest ones", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const asked: { after?: string | null; startAfter?: string | null }[] = [];
    answerVenue(next);
    answerLatestGames(next, [finished]);
    next.onFetch(
      answer(GamesDocument, ({ input: { startAfter, ...input }, sort, after }) => {
        expect(input).toEqual({ venueId: "9", gameStatuses: ["SCHEDULED", "IN_PROGRESS"] });
        expect(sort).toEqual([{ field: "START_DATE", direction: "ASC" }]);
        asked.push({ after, startAfter });
        const games = after
          ? mockGameList([mockGameCard({ id: "game-later" })])
          : { ...mockGameList([coming]), pageInfo: { hasNextPage: true, endCursor: "cursor-1" } };
        return { data: { games } };
      }),
    );
    await page.goto(VENUE);
    const more = page.getByRole("button", { name: "Load More" });
    await waitUntilLive(more);
    await expect(page.getByRole("region", { name: "Latest Games" }).getByRole("link")).toHaveCount(1);
    expect(asked).toHaveLength(1);

    await more.click();

    const games = page.getByRole("region", { name: "Coming Games" }).getByRole("link");
    await expect(games).toHaveCount(2);
    await expect(more).toHaveCount(0);
    expect(asked).toEqual([
      { after: undefined, startAfter: asked[0].startAfter },
      { after: "cursor-1", startAfter: asked[0].startAfter },
    ]);
  });

  test("[CRITICAL] a venue without games says so, and still where it is", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerVenue(next, { sports: [] });
    answerVenueGames(next);
    await page.goto(VENUE);

    const main = page.locator("#main-content");
    await expect(main.getByText("No games planned")).toBeVisible();
    await expect(main.getByText("1 River Road, Springfield, IL, 62701, US")).toBeVisible();
    await expect(main.getByRole("link", { name: "Create a Game Here" })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Latest Games" })).toHaveCount(0);
    await expect(main.getByRole("list", { name: "Sports" })).toHaveCount(0);
  });

  test("[CRITICAL] an unknown venue is not found, for a visitor too", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    next.onFetch(answer(VenuePageDocument, () => ({ data: { venue: null } })));
    await page.goto(VENUE);

    await expect(page.getByText("Page not found")).toBeVisible();
    await expect(page).toHaveTitle("Venue | Playground");
  });

  for (const part of ["Coming Games", "Latest Games"] as const) {
    test(`${part} that cannot be read leave the rest standing, and can be tried again`, async ({
      unauthenticatedPage: page,
      next,
    }) => {
      let isBroken = true;
      answerVenue(next);
      const games = mockGameList([coming]);
      if (part === "Coming Games") {
        answerLatestGames(next, [finished]);
        next.onFetch(
          answer(GamesDocument, () =>
            isBroken ? new Response(null, { status: 500 }) : { data: { games } },
          ),
        );
      } else {
        next.onFetch(answer(GamesDocument, () => ({ data: { games } })));
        next.onFetch(
          answer(LatestGamesAtVenueDocument, () =>
            isBroken ? new Response(null, { status: 500 }) : { data: { games } },
          ),
        );
      }
      await page.goto(VENUE);

      const main = page.locator("#main-content");
      const broken = main.getByRole("region", { name: part });
      await expect(broken.getByRole("alert")).toHaveText("Something went wrong");
      await expect(main.getByRole("alert")).toHaveCount(1);
      await expect(main.getByRole("link", { name: /Reds|Greens/ })).toHaveCount(1);

      isBroken = false;
      const retry = broken.getByRole("button", { name: "Try again" });
      await waitUntilLive(retry);
      await retry.click();
      await expect(broken.getByRole("link")).toHaveCount(1);
      await expect(main.getByRole("alert")).toHaveCount(0);
    });
  }

  test("[CRITICAL] a visitor creates a game here: signs in, and finds the venue in the form", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    letKeycloakAnswer(next);
    answerVenue(next);
    answerVenueGames(next);
    next.onFetch(
      answer(ChosenVenueDocument, ({ id }) => {
        expect(id).toBe("9");
        return { data: { venue: mockVenue() } };
      }),
    );
    await page.goto(VENUE);
    await page.getByRole("link", { name: "Create a Game Here" }).click();
    await expectSignInState(page, "/en/game");

    await signIn(page, page.locator("#main-content"));

    await expect(page).toHaveURL(/\/en\/game\?venue=9$/);
    await expect(page.getByRole("combobox", { name: "Where?" })).toHaveValue(
      "Riverside Park, 1 River Road, Springfield, IL, 62701, US",
    );
  });

  test("everything fits on a phone of 320 pixels, also with a long name", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const unbroken = "Donaudampfschifffahrtsgesellschaftskapitän";
    answerVenue(next, {
      name: `${unbroken} Memorial Park`,
      sports: ["BASKETBALL", "SOCCER", "TENNIS", "VOLLEYBALL", "PICKLEBALL"],
    });
    answerVenueGames(next, {
      coming: [mockGameCard({ participants: sides(unbroken, "Blues") })],
      latest: [finished],
    });
    await page.goto(VENUE);

    await expect(page.getByRole("region", { name: "Latest Games" })).toBeVisible();
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth),
    ).toBe(0);
    await expect(page.getByRole("link", { name: "Create a Game Here" })).toBeInViewport({ ratio: 1 });
  });
});
