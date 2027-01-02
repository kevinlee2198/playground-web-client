import { test, expect } from "../fixtures/test-fixtures";
import { FeedGamesDocument } from "@/features/home/reads/feed-games.generated";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { NextGamesDocument } from "@/features/home/next-games.generated";
import { expectToKeepFocus } from "../fixtures/focus";
import { mockSavedAnswer } from "../fixtures/game-answers";
import {
  answerFeed,
  answerFeedGames,
  answerGames,
  answerNextGames,
  NOTHING_NEXT,
} from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { mockGameCard, mockGameList, mockRecentDateOnlyGame } from "../fixtures/mock-data/game-cards";
import {
  belongsToGroup,
  belongsToSeason,
  mockAthletes,
  mockTeam,
  mockUserRef,
  startInNewYork,
} from "../fixtures/mock-data/games";
import { scrollsSideways } from "../fixtures/scrolls-sideways";

const inDays = (days: number) =>
  startInNewYork(new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString());

const myPlace = mockAthletes(mockUserRef("user-me", "Test Player"));

const leagueNight = mockGameCard({
  id: "league-night",
  ...inDays(1),
  ...belongsToSeason,
  kind: "REGULAR",
  place: { name: "A gym", address: { city: "Test City", state: "TS" } },
  court: "Field 2",
  sides: [
    mockTeam({
      id: "reds",
      name: "Reds",
      athletes: myPlace,
      answers: { in: 7, notAnswered: null, cannot: null },
    }),
    mockTeam({ id: "blues", name: "Blues" }),
  ],
  viewerAthlete: { id: myPlace[0].id, answer: null, waitingPosition: null, invitedBy: null },
});

const hoops = mockGameCard({ id: "hoops", ...inDays(2), ...belongsToGroup });

const cancelledRun = mockGameCard({
  id: "cancelled-run",
  ...inDays(3),
  ...belongsToGroup,
  group: { id: "group-2", name: "Morning Run" },
  gameStatus: "CANCELLED",
});

const waitingScore = {
  ...mockGameCard({
    id: "waiting-score",
    ...inDays(-2),
    ...belongsToSeason,
    kind: "REGULAR",
    sides: [mockTeam({ id: "greens", name: "Greens" }), mockTeam({ id: "golds", name: "Golds" })],
  }),
  viewerScoreStep: "SEND" as const,
};

test.describe("Home / Feed Page", () => {
  test("[CRITICAL] unauthenticated: renders without error", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerGames(next);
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
    answerNextGames(next, () => NOTHING_NEXT);
    await authenticatedPage.goto("/en");

    await expect(authenticatedPage.locator("main a[href$='/game/feed-2']")).toBeVisible();
    await expect(authenticatedPage.getByRole("heading", { name: "Next games" })).toHaveCount(0);
  });

  test("authenticated: answers the next games, and sees the scores that wait", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    answerFeedGames(next, []);
    const saidNo = new Set<string>();
    answerNextGames(next, () => ({
      nextGames: {
        edges: [leagueNight, hoops, cancelledRun]
          .filter(({ id }) => !saidNo.has(id))
          .map((node) => ({ node })),
      },
      waitingScores: {
        edges: [{ node: waitingScore }],
        pageInfo: { hasNextPage: true },
      },
    }));
    next.onFetch(
      answer(AnswerGameDocument, ({ input }) => {
        expect(input).toMatchObject({ answer: "OUT" });
        saidNo.add(input.gameId);
        return {
          data: {
            answerGame: mockSavedAnswer({
              id: input.gameId,
              revision: 2,
              viewerAthlete: { answer: "OUT", waitingPosition: null, invitedBy: null },
            }),
          },
        };
      }),
    );
    await page.goto("/en");

    const games = page.getByRole("region", { name: "Next games" });
    await expect(games.getByText("Reds: 7 in")).toBeVisible();
    await expect(games.getByRole("link", { name: /Morning Run.*Cancelled/ })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Scores that wait for you" }).getByRole("link"),
    ).toHaveText([/Greens – Golds.*Send the score/, "Show all"]);
    expect(await scrollsSideways(page)).toBe(false);

    const onTheLine = games
      .getByRole("group", { name: /Tuesday Hoops/ })
      .getByRole("button", { name: "Can't make it" });
    await waitUntilLive(onTheLine);
    await onTheLine.focus();
    await page.keyboard.press("Enter");

    await expect(games.getByText("Tuesday Hoops")).toHaveCount(0);
    await expect(games.getByText("Morning Run")).toBeVisible();
    await expectToKeepFocus(page.getByRole("heading", { name: "Next games" }));
  });

  test("authenticated: the feed stands when the next games cannot be read, until they can", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerFeedGames(next);
    next.onFetch(answer(NextGamesDocument, () => new Response(null, { status: 500 })));
    await page.goto("/en");

    const games = page.getByRole("region", { name: "Next games" });
    const retry = games.getByRole("button", { name: "Try again" });
    await expect(games.getByText("Something went wrong")).toBeVisible();
    await expect(page.getByText("Test City, TS")).toBeVisible();

    answerNextGames(next, () => ({ ...NOTHING_NEXT, nextGames: { edges: [{ node: hoops }] } }));
    await waitUntilLive(retry);
    await retry.click();

    await expect(games.getByText("Tuesday Hoops")).toBeVisible();
  });

  test("authenticated: the next games stand when the feed cannot be read", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerNextGames(next, () => ({ ...NOTHING_NEXT, nextGames: { edges: [{ node: hoops }] } }));
    next.onFetch(answer(FeedGamesDocument, () => new Response(null, { status: 500 })));
    await page.goto("/en");

    await expect(page.getByText("Failed to load activity feed")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Next games" }).getByText("Tuesday Hoops"),
    ).toBeVisible();
  });

  test("authenticated: a card on a phone says the whole place beside a long court", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const place = {
      name: "Riverside Recreation Center",
      address: { city: "San Francisco", state: "CA" },
    };
    const court = "North field behind the parking lot, second gate";
    answerFeed(next, [mockGameCard({ place, court })]);
    await page.goto("/en");

    const where = page.locator("main a[href*='/game/']").getByText(/Riverside Recreation Center/);
    await expect(where).toBeVisible();
    expect(await where.evaluate((text) => text.scrollWidth <= text.clientWidth)).toBe(true);
    await expect(where).toContainText("second gate · San Francisco, CA");
    expect(await scrollsSideways(page)).toBe(false);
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
