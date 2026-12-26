import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { GameCatchUpDocument } from "@/app/api/games/[id]/live/game-catch-up.generated";
import {
  answerCatchUp,
  answerGamePage,
  answerVisitedGamePage,
} from "../fixtures/game-answers";
import { serveGameEvents } from "../fixtures/game-events";
import { answer } from "../fixtures/graphql-mock";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockBasketballStatsRow, mockGameStats } from "../fixtures/mock-data/game-stats";
import {
  liveGameOf,
  type MockGame,
  type MockTeam,
  mockGame,
  mockTeam,
  mockUserRef,
  nothingAllowed,
  pointsScore,
  tennisDoubles,
} from "../fixtures/mock-data/games";
import { expect, test } from "../fixtures/test-fixtures";

const maya = mockUserRef("user-maya", "Maya Lee");
const NOT_LIVE = "Not live. Reconnecting…";

function game(revision: number, homeScore: number, homeRoster = [maya]): MockGame {
  return mockGame({
    id: "game-live",
    revision,
    gameStatus: "IN_PROGRESS",
    ...nothingAllowed,
    canEnterStats: true,
    participants: buildConnection([
      mockTeam({
        id: "home",
        name: "Home Team",
        roster: homeRoster,
        score: pointsScore(homeScore),
      }),
      mockTeam({
        id: "away",
        name: "Away Team",
        score: pointsScore(4),
      }),
    ]),
  });
}

function scoredGame(
  revision: number,
  home: MockTeam["score"],
  away: MockTeam["score"],
): MockGame {
  return {
    ...game(revision, 0),
    participants: buildConnection([
      mockTeam({ id: "home", name: "Home Team", score: home }),
      mockTeam({ id: "away", name: "Away Team", score: away }),
    ]),
  };
}

function statsOf(points: number, version: number) {
  return { BASKETBALL: [mockBasketballStatsRow({ id: "7", version, user: maya, points })] };
}

function scoreboard(page: Page) {
  return page
    .locator("[aria-live='polite'][aria-atomic='true']")
    .filter({ hasText: "Home Team" });
}

function homeScore(page: Page, score: number) {
  return scoreboard(page).getByText(String(score), { exact: true });
}

function joinButtonOf(page: Page, teamName: string) {
  return page
    .locator(".shadow-card")
    .filter({ hasText: teamName })
    .getByRole("button", { name: "Join Team" });
}

function points(page: Page, value: number | "no value") {
  return page.getByRole("gridcell", { name: `Maya Lee, Points, ${value}` });
}

async function openGame(page: Page, next: NextFixture) {
  answerGamePage(next, game(5, 9), statsOf(9, 1));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(homeScore(page, 9)).toBeVisible();
  await expect(points(page, 9)).toBeVisible();
  return events;
}

test("an event changes the score and the stats of an open game", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();

  subscription.send({ __typename: "GameScoreUpdatedEvent", game: liveGameOf(game(6, 11)) });
  subscription.send({
    __typename: "GameStatsChangedEvent",
    stats: mockGameStats(statsOf(11, 2)),
  });

  await expect(homeScore(page, 11)).toBeVisible();
  await expect(points(page, 11)).toBeVisible();
  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
});

test("one event changes the score of both sides", async ({ authenticatedPage: page, next }) => {
  answerGamePage(next, scoredGame(5, pointsScore(9), pointsScore(4)));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(scoreboard(page)).toHaveText(/^Home Team9\D+Away Team4$/);

  (await events.subscription()).send({
    __typename: "GameScoreUpdatedEvent",
    game: liveGameOf(scoredGame(6, pointsScore(11), pointsScore(8))),
  });

  await expect(scoreboard(page)).toHaveText(/^Home Team11\D+Away Team8$/);
});

test("a first score replaces the matchup", async ({ authenticatedPage: page, next }) => {
  answerGamePage(next, scoredGame(5, null, null));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(scoreboard(page)).toContainText("Home Team vs Away Team");

  (await events.subscription()).send({
    __typename: "GameScoreUpdatedEvent",
    game: liveGameOf(scoredGame(6, pointsScore(2), pointsScore(0))),
  });

  await expect(scoreboard(page)).toHaveText(/^Home Team2\D+Away Team0$/);
});

test("the start of the subscription brings what the page missed", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  answerCatchUp(next, game(7, 13), statsOf(13, 3));

  (await events.subscription()).start();

  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, 13)).toBeVisible();
});

test("a catch-up older than what the page shows is dropped, stats included, and another brings what it had", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  subscription.send({ __typename: "GameScoreUpdatedEvent", game: liveGameOf(game(8, 15)) });
  await expect(homeScore(page, 15)).toBeVisible();
  const seen = await page.evaluateHandle(() => {
    const texts = new Set<string>();
    new MutationObserver(() => texts.add(document.body.innerText)).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return texts;
  });

  answerCatchUp(next, game(6, 77), statsOf(88, 9));
  const caughtUp = page.waitForResponse("**/api/games/game-live/live");
  subscription.start();
  await (await caughtUp).finished();
  answerCatchUp(next, game(9, 17), statsOf(19, 10));

  await expect(homeScore(page, 17)).toBeVisible();
  await expect(points(page, 19)).toBeVisible();
  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
  const texts = await seen.evaluate((each) => [...each].join(" "));
  expect(texts).not.toMatch(/77|88/);
});

test("an error leads to a new subscription and a catch-up, and the page says it is not live meanwhile", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);

  (await events.subscription()).fail("UNAVAILABLE");
  const second = await events.subscription(2);

  await expect(page.getByRole("status").filter({ hasText: NOT_LIVE })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload" })).toHaveCount(0);

  answerCatchUp(next, game(7, 13), statsOf(13, 3));
  second.start();

  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, 13)).toBeVisible();
});

test("an update takes a withdrawn invitation away, and the edit form opens with the new details", async ({
  authenticatedPage: page,
  next,
}) => {
  const answers = { ...nothingAllowed, canUpdate: true };
  const open = {
    ...game(5, 9),
    ...answers,
    startDate: "2026-12-01T12:00:00Z",
    viewerInvitation: {
      id: "invitation-1",
      status: "PENDING",
      inviter: { id: "user-olive", displayName: "Olive" },
    },
  } satisfies MockGame;
  answerGamePage(next, open);
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
  const subscription = await events.subscription();

  subscription.send({
    __typename: "GameUpdatedEvent",
    game: {
      ...open,
      revision: 6,
      startDate: "2027-01-15T12:00:00Z",
      statEntryMode: "MANAGER_ONLY",
      viewerInvitation: null,
      location: {
        id: "location-2",
        name: "Harbor Gym",
        address: {
          street: null,
          city: "New City",
          state: "NC",
          postalCode: null,
          country: "US",
        },
        coordinates: null,
      },
    },
  });
  subscription.send({
    __typename: "GameScoreUpdatedEvent",
    game: liveGameOf({ ...open, ...game(7, 11), ...answers }),
  });

  await expect(homeScore(page, 11)).toBeVisible();
  await expect(page.getByRole("button", { name: "Decline" })).toHaveCount(0);
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByRole("button", { name: "January 15, 2027" })).toBeVisible();
  await expect(form.getByRole("combobox")).toHaveValue(/New City/);
  await expect(form.getByRole("radio", { name: "Manager only" })).toBeChecked();
});

test("a live update changes the buttons", async ({ authenticatedPage: page, next }) => {
  const noah = mockUserRef("user-noah", "Noah Kim");
  const olive = mockUserRef("user-olive", "Olive Park");
  const planned = mockGame({
    id: "game-live",
    revision: 5,
    ...tennisDoubles,
    participants: buildConnection([
      mockTeam({ id: "home", name: "Home Team", roster: [maya], canJoin: true }),
      mockTeam({ id: "away", name: "Away Team", roster: [noah, olive] }),
    ]),
  });
  answerGamePage(next, planned);
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  const start = page.getByRole("button", { name: "Start Game" });
  const end = page.getByRole("button", { name: "End Game" });
  await expect(start).toBeVisible();
  await expect(end).toHaveCount(0);
  await expect(joinButtonOf(page, "Home Team")).toBeVisible();
  await expect(joinButtonOf(page, "Away Team")).toHaveCount(0);

  const started = mockGame({
    id: "game-live",
    revision: 6,
    gameStatus: "IN_PROGRESS",
    ...tennisDoubles,
    participants: buildConnection([
      mockTeam({ id: "home", name: "Home Team", roster: [maya, noah] }),
      mockTeam({ id: "away", name: "Away Team", roster: [olive], canJoin: true }),
    ]),
  });
  (await events.subscription()).send({
    __typename: "GameStartedEvent",
    game: liveGameOf(started),
  });

  await expect(end).toBeVisible();
  await expect(start).toHaveCount(0);
  await expect(joinButtonOf(page, "Home Team")).toHaveCount(0);
  await expect(joinButtonOf(page, "Away Team")).toBeVisible();
});

test("a player who is removed and added again gets the kept stats back", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  subscription.send({ __typename: "TeamRosterUpdatedEvent", game: liveGameOf(game(6, 11, [])) });
  await expect(homeScore(page, 11)).toBeVisible();
  await expect(points(page, 9)).toHaveCount(0);

  answerCatchUp(next, game(7, 13), statsOf(9, 1));
  subscription.send({ __typename: "TeamRosterUpdatedEvent", game: liveGameOf(game(7, 13)) });

  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, 9)).toBeVisible();
});

test("a catch-up takes away stats the server has deleted", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  answerCatchUp(next, game(7, 13), { BASKETBALL: [] });

  (await events.subscription()).start();

  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, "no value")).toBeVisible();
  await expect(points(page, 9)).toHaveCount(0);
});

test("stats deleted with a player who was removed and added again at once go away", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  answerCatchUp(next, game(7, 13), { BASKETBALL: [] });
  const caughtUp = page.waitForResponse("**/api/games/game-live/live");

  subscription.send({ __typename: "TeamRosterUpdatedEvent", game: liveGameOf(game(6, 11, [])) });
  subscription.send({ __typename: "TeamRosterUpdatedEvent", game: liveGameOf(game(7, 13)) });
  await (await caughtUp).finished();

  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, "no value")).toBeVisible();
  await expect(points(page, 9)).toHaveCount(0);
});

test("a failed catch-up is repeated until it brings what the page missed", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  next.onFetch(answer(GameCatchUpDocument, () => new Response(null, { status: 503 })));

  subscription.start();
  await expect(page.getByRole("status").filter({ hasText: NOT_LIVE })).toBeVisible({
    timeout: 15_000,
  });
  answerCatchUp(next, game(7, 13), statsOf(13, 3));

  await expect(homeScore(page, 13)).toBeVisible({ timeout: 15_000 });
  await expect(points(page, 13)).toBeVisible();
  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
});

test("a game that is gone stops the live updates, and stays on the page", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  next.onFetch(answer(GameCatchUpDocument, () => ({ data: { game: null } })));

  subscription.start();

  await expect(
    page.getByRole("status").filter({ hasText: "Live updates have stopped" }),
  ).toBeVisible();
  await expect(homeScore(page, 9)).toBeVisible();
  await expect(points(page, 9)).toBeVisible();
});

test("a signed-out viewer catches up, and is told on a narrow screen when live updates stop", async ({
  unauthenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  answerVisitedGamePage(next, game(5, 9), statsOf(9, 1));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  answerCatchUp(next, game(7, 13), statsOf(13, 3));
  const subscription = await events.subscription();
  subscription.start();
  await expect(homeScore(page, 13)).toBeVisible();
  await expect(page.getByText("Live updates have stopped")).toHaveCount(0);

  subscription.fail("FORBIDDEN");

  const status = page.getByRole("status").filter({ hasText: "Live updates have stopped" });
  await expect(status).toBeVisible();
  const line = status.locator("..");
  await expect(line.getByRole("button", { name: "Sign In" })).toBeInViewport({ ratio: 1 });
  await expect(line.getByRole("button", { name: "Reload" })).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
