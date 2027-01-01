import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { MyGroupsDocument } from "@/features/group/reads/my-groups.generated";
import { mockMyGroups } from "../fixtures/mock-data/group-page";
import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import { expectSignInState, openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";
import { GamesDocument } from "@/features/find-games/reads/games.generated";
import { answerGames } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerGroupsToAddTo } from "../fixtures/group-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { MyLeaguesDocument } from "@/features/league/reads/my-leagues.generated";
import { mockLeagueRow, mockMyLeagues } from "../fixtures/mock-data/league";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { mockGameCard, mockGameList, mockRecentDateOnlyGame } from "../fixtures/mock-data/game-cards";
import { startInNewYork } from "../fixtures/mock-data/games";

function answerMyGroups(next: NextFixture, groups?: Parameters<typeof mockMyGroups>[0]) {
  next.onFetch(answer(MyGroupsDocument, () => ({ data: { myGroups: mockMyGroups(groups) } })));
}

async function chooseSport(page: Page, name: string) {
  await page.getByRole("main").getByRole("combobox").first().click();
  await page.getByRole("option", { name }).click({ scroll: "none" });
}

test.describe("Games List Page", () => {
  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/games");
  });

  test("coming here after the session has ended asks to sign in, with the focus on the title", async ({
    authenticatedPage,
    context,
    next,
  }) => {
    answerGroupsToAddTo(next);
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

  test("authenticated: a card is a link named by the game it shows", async ({
    authenticatedPage,
    next,
  }) => {
    answerGames(next);
    await authenticatedPage.goto("/en/games");
    await expect(
      authenticatedPage.getByRole("link", { name: /Basketball · 5v5.*Test City, TS/ }),
    ).toBeVisible();
  });

  test("authenticated: Not answered asks the server for the games the person has not answered", async ({
    authenticatedPage: page,
    next,
  }) => {
    next.onFetch(
      answer(GamesDocument, ({ input }) => ({
        data: {
          games: mockGameList(
            input?.notAnsweredByMe
              ? [
                  mockGameCard({
                    id: "game-asked",
                    ...startInNewYork(new Date(Date.now() + 86_400_000).toISOString()),
                    viewerAthlete: {
                      id: "my-place",
                      answer: null,
                      waitingPosition: null,
                      invitedBy: { name: "Bob Example" },
                    },
                  }),
                ]
              : [mockGameCard({ id: "game-other" })],
          ),
        },
      })),
    );
    await page.goto("/en/games?myGames=true");
    const main = page.getByRole("main");
    await expect(main.locator("a[href$='/game/game-other']")).toBeVisible();
    const notAnswered = main.getByRole("button", { name: "Not answered" });
    await waitUntilLive(notAnswered);

    await notAnswered.click();

    await expect(main.locator("a[href$='/game/game-asked']")).toBeVisible();
    await expect(main.getByText("Bob Example asks: are you in?")).toBeVisible();
    await expect(main.locator("a[href$='/game/game-other']")).toHaveCount(0);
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

  test("authenticated: on a phone, a long name of a place is cut and its city stays in view", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGames(next, [
      mockGameCard({
        place: {
          name: "Riverside Park and Recreation Center",
          address: { city: "Los Angeles", state: "CA" },
        },
      }),
    ]);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/en/games");
    await page.getByText("Los Angeles, CA").scrollIntoViewIfNeeded();

    await expect(page.getByText("Los Angeles, CA")).toBeInViewport({ ratio: 1 });
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth),
    ).toBe(0);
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

  test("authenticated: picking a day in the filters keeps the reader's place", async ({
    authenticatedPage: page,
    next,
  }) => {
    next.onFetch(
      answer(GamesDocument, ({ input }) => ({
        data: {
          games: mockGameList(
            Array.from({ length: 10 }, (_, i) =>
              mockGameCard({ id: `${input.startBefore ? "filtered" : "every"}-${i}` }),
            ),
          ),
        },
      })),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en/games");
    const label = page.getByText("To", { exact: true });
    const pickDate = page.getByRole("button", { name: "Pick a date" }).last();
    await waitUntilLive(pickDate);
    await label.evaluate((element) => element.scrollIntoView({ block: "start" }));
    await pickDate.click();
    const day = page.getByRole("gridcell").getByRole("button", { name: /15th/ });
    await expect(day).toBeInViewport({ ratio: 1 });
    const placeOnScreen = () => label.evaluate((element) => element.getBoundingClientRect().top);
    const place = await placeOnScreen();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    // Playwright scrolls the page itself when it presses something that is still moving.
    await day.click({ scroll: "none" });

    await expect(page.locator("main a[href$='/game/filtered-0']")).toBeAttached();
    expect(Math.abs((await placeOnScreen()) - place)).toBeLessThan(1);
  });

  test("authenticated: every choice counts, also one made while the list for the last one is loading", async ({
    authenticatedPage: page,
    next,
  }) => {
    let mayAnswer: PromiseWithResolvers<void> | null = null;
    next.onFetch(
      answer(GamesDocument, async ({ input, sort }) => {
        const search = `${input.sportType ?? "every"}-${[sort].flat()[0]?.direction}`;
        await mayAnswer?.promise;
        return { data: { games: mockGameList([mockGameCard({ id: search })]) } };
      }),
    );
    const listFor = (search: string) => page.locator(`main a[href$='/game/${search}']`);
    const loading = page.getByRole("main").getByRole("status").getByText("Loading…");
    await page.goto("/en/games");
    await waitUntilLive(page.getByRole("button", { name: "Newest First" }));

    mayAnswer = Promise.withResolvers<void>();
    await chooseSport(page, "Tennis");
    await page.getByRole("button", { name: "Newest First" }).click();
    await expect(loading).toHaveCount(1);
    await expect(listFor("every-DESC")).toBeVisible();
    mayAnswer.resolve();
    await expect(listFor("TENNIS-ASC")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/games\?sportType=TENNIS&sortDir=ASC$/);
    await expect(loading).toHaveCount(0);

    mayAnswer = Promise.withResolvers<void>();
    await chooseSport(page, "Soccer");
    await chooseSport(page, "Tennis");
    await page.getByRole("button", { name: "Oldest First" }).click();
    await expect(loading).toHaveCount(1);
    await expect(listFor("TENNIS-ASC")).toBeVisible();
    mayAnswer.resolve();
    await expect(listFor("TENNIS-DESC")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/games\?sportType=TENNIS&sortDir=DESC$/);

    await page.goBack();
    await expect(listFor("TENNIS-ASC")).toBeVisible();
    await expect(page.getByRole("button", { name: "Oldest First" })).toBeVisible();
    await page.goBack();
    await expect(listFor("every-DESC")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/games$/);
  });

  test("authenticated: a tab pressed while the list for a sport is loading keeps that sport", async ({
    authenticatedPage: page,
    next,
  }) => {
    let mayAnswer: PromiseWithResolvers<void> | null = null;
    next.onFetch(
      answer(GamesDocument, async ({ input }) => {
        const search = `${input.nearLocation ? "near" : "every"}-${input.sportType}`;
        await mayAnswer?.promise;
        return { data: { games: mockGameList([mockGameCard({ id: search })]) } };
      }),
    );
    const listFor = (search: string) => page.locator(`main a[href$='/game/${search}']`);
    const discover = page.getByRole("tab", { name: "Discover" });
    const browse = page.getByRole("tab", { name: "Browse" });
    const place = "lat=30.27&lng=-97.74&loc=Austin";
    await page.goto(`/en/games?${place}`);
    await expect(listFor("every-undefined")).toBeVisible();
    await waitUntilLive(discover);

    mayAnswer = Promise.withResolvers<void>();
    await chooseSport(page, "Tennis");
    await discover.click();
    await expect(discover).toHaveAttribute("aria-selected", "true");
    mayAnswer.resolve();
    await expect(listFor("near-TENNIS")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/en/games\\?${place}&sportType=TENNIS&tab=discover$`));

    mayAnswer = Promise.withResolvers<void>();
    await page.getByRole("button", { name: "Soccer", exact: true }).click();
    await browse.click();
    await expect(browse).toHaveAttribute("aria-selected", "true");
    mayAnswer.resolve();
    await expect(listFor("every-SOCCER")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/en/games\\?${place}&sportType=SOCCER&tab=my$`));

    await page.goBack();
    await expect(listFor("near-TENNIS")).toBeVisible();
    await expect(discover).toHaveAttribute("aria-selected", "true");
  });

  test("authenticated: Clear Filters below an empty list shows every game, with the focus on the filters", async ({
    authenticatedPage: page,
    next,
  }) => {
    let mayAnswer: PromiseWithResolvers<void> | null = null;
    next.onFetch(
      answer(GamesDocument, async ({ input, sort }) => {
        const search = `${input.sportType ?? "every"}-${[sort].flat()[0]?.direction}`;
        await mayAnswer?.promise;
        const games = input.sportType ? [] : [mockGameCard({ id: search })];
        return { data: { games: mockGameList(games) } };
      }),
    );
    await page.goto("/en/games?sportType=TENNIS&myGames=true");
    const clear = page.getByRole("link", { name: "Clear Filters" });
    await waitUntilLive(clear);

    mayAnswer = Promise.withResolvers<void>();
    await clear.focus();
    await clear.press("Enter");
    await expect(page.getByRole("heading", { name: "Filters", exact: true })).toBeFocused();
    await page.getByRole("button", { name: "Newest First" }).click();
    mayAnswer.resolve();

    await expect(page.locator("main a[href$='/game/every-ASC']")).toBeVisible();
    await expect(page).toHaveURL(/\/en\/games\?sortDir=ASC$/);
  });

  for (const { choice, choose } of [
    {
      choice: "a sport",
      choose: (page: Page) => chooseSport(page, "Tennis"),
    },
    {
      choice: "another direction",
      choose: (page: Page) => page.getByRole("button", { name: "Newest First" }).click(),
    },
  ]) {
    test(`authenticated: while the list for ${choice} is loading, the page says so and nothing moves`, async ({
      authenticatedPage: page,
      next,
    }) => {
      const mayAnswer = Promise.withResolvers<void>();
      next.onFetch(
        answer(GamesDocument, async ({ input, sort }) => {
          const isChosen = input.sportType === "TENNIS" || [sort].flat()[0]?.direction === "ASC";
          if (isChosen) await mayAnswer.promise;
          return {
            data: { games: mockGameList([mockGameCard({ id: isChosen ? "chosen" : "every" })]) },
          };
        }),
      );
      await page.goto("/en/games");
      const loading = page.getByRole("main").getByRole("status").getByText("Loading…");
      const shownList = page.locator("main a[href$='/game/every']");
      await waitUntilLive(page.getByRole("button", { name: "Newest First" }));
      await expect(loading).toHaveCount(0);
      const controls = page.getByRole("main").getByRole("combobox");
      const places = () =>
        Promise.all(
          [shownList, controls.first(), controls.last()].map((element) =>
            element.evaluate((shown) => {
              const { x, y } = shown.getBoundingClientRect();
              return { x, y };
            }),
          ),
        );
      const before = await places();

      await choose(page);

      await expect(loading).toHaveCount(1);
      expect(await places()).toEqual(before);

      mayAnswer.resolve();
      await expect(page.locator("main a[href$='/game/chosen']")).toBeVisible();
      await expect(loading).toHaveCount(0);
    });
  }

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

  test("[CRITICAL] authenticated: Groups & leagues leads to the groups and leagues of the person", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGames(next);
    answerMyGroups(next);
    next.onFetch(answer(MyLeaguesDocument, () => ({ data: { myLeagues: mockMyLeagues() } })));
    await page.goto("/en/games");
    const tab = page.getByRole("tab", { name: "Groups & leagues" });
    await waitUntilLive(tab);
    await tab.click();

    await expect(
      page.getByRole("link", { name: "Autumn League Soccer · Autumn 2026" }),
    ).toHaveAttribute("href", "/en/league/7");
    await expect(page.getByRole("link", { name: "Tuesday Hoops Basketball" })).toHaveAttribute(
      "href",
      "/en/group/group-1",
    );
    await expect(page).toHaveURL(/\/en\/games\?tab=groups$/);
    await expect(tab).toHaveAttribute("aria-selected", "true");

    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: "A group" })).toHaveAttribute(
      "href",
      "/en/group/new",
    );
    await expect(page.getByRole("menuitem", { name: "A league" })).toHaveAttribute(
      "href",
      "/en/league/new",
    );
  });

  test("authenticated: somebody without a group or a league is told so", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerMyGroups(next, []);
    next.onFetch(answer(MyLeaguesDocument, () => ({ data: { myLeagues: mockMyLeagues([]) } })));
    await page.goto("/en/games?tab=groups");

    await expect(page.getByText("No groups or leagues yet")).toBeVisible();
  });

  test("authenticated: leagues that cannot be read leave the groups standing, and can be tried again", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerMyGroups(next);
    let isBroken = true;
    next.onFetch(
      answer(MyLeaguesDocument, () =>
        isBroken ? new Response(null, { status: 500 }) : { data: { myLeagues: mockMyLeagues() } },
      ),
    );
    await page.goto("/en/games?tab=groups");
    const main = page.locator("#main-content");
    await expect(main.getByRole("alert")).toHaveText("Something went wrong");
    await expect(main.getByRole("link", { name: /Tuesday Hoops/ })).toBeVisible();

    isBroken = false;
    const retry = main.getByRole("button", { name: "Try again" });
    await waitUntilLive(retry);
    await retry.click();
    await expect(main.getByRole("link", { name: /Autumn League/ })).toBeVisible();
  });

  test("authenticated: Groups & leagues fits on a phone of 320 pixels, also with a long name", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const name = "Donaudampfschifffahrtsgesellschaft League";
    answerMyGroups(next, [{ name: "Donaudampfschifffahrtsgesellschaft Hoops" }]);
    const leagues = [mockLeagueRow({ name }), mockLeagueRow({ id: "8" })];
    next.onFetch(answer(MyLeaguesDocument, () => ({ data: { myLeagues: mockMyLeagues(leagues) } })));
    await page.goto("/en/games?tab=groups");
    await expect(page.getByRole("link", { name })).toBeVisible();

    expect(await scrollsSideways(page)).toBe(false);
    for (const tab of await page.getByRole("tab").all()) {
      await expect(tab).toBeInViewport({ ratio: 1 });
      expect(await tab.evaluate((box) => box.scrollWidth <= box.clientWidth)).toBe(true);
    }
  });
});
