import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  answerGamePage,
  answerMissingGamePage,
  answerVisitedGamePage,
} from "../fixtures/game-answers";
import { serveGameEvents } from "../fixtures/game-events";
import { mockBasketballStatsRow, mockTennisStatsRow } from "../fixtures/mock-data/game-stats";
import {
  type MockGame,
  type MockSide,
  athleteIdOf,
  mockAthletes,
  mockGame,
  mockTeam,
  mockUserRef,
  nothingAllowed,
  pointsScore,
  startInNewYork,
  tennisDoubles,
} from "../fixtures/mock-data/games";
import { NOT_AVAILABLE } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const maya = mockUserRef("user-maya", "Maya Lee");
const NOT_LIVE = "Not live. Reconnecting…";

function game(revision: number, homeScore: number, homeAthletes = [maya]): MockGame {
  return mockGame({
    id: "game-live",
    revision,
    gameStatus: "IN_PROGRESS",
    ...nothingAllowed,
    canEnterStats: true,
    sides: [
      mockTeam({
        id: "home",
        name: "Home Team",
        athletes: mockAthletes(...homeAthletes),
        score: pointsScore(homeScore),
      }),
      mockTeam({
        id: "away",
        name: "Away Team",
        score: pointsScore(4),
      }),
    ],
  });
}

function scoredGame(
  revision: number,
  home: MockSide["score"],
  away: MockSide["score"],
): MockGame {
  return {
    ...game(revision, 0),
    sides: [
      mockTeam({ id: "home", name: "Home Team", score: home }),
      mockTeam({ id: "away", name: "Away Team", score: away }),
    ],
  };
}

function statsOf(points: number, version: number) {
  return { BASKETBALL: [mockBasketballStatsRow({ id: "7", version, athlete: { id: athleteIdOf(maya) }, points })] };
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

  subscription.change(game(6, 11));
  subscription.stats(statsOf(11, 2));

  await expect(homeScore(page, 11)).toBeVisible();
  await expect(points(page, 11)).toBeVisible();
  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
});

test("an event changes the stats of a tennis game", async ({ authenticatedPage: page, next }) => {
  const tennisGame = { ...game(5, 0), ...tennisDoubles };
  const acesOf = (aces: number, version: number) => ({
    TENNIS: [
      mockTennisStatsRow({ id: "7", version, athlete: { id: athleteIdOf(maya) }, aces }),
    ],
  });
  const aces = (value: number) => page.getByRole("gridcell", { name: `Maya Lee, Aces, ${value}` });
  answerGamePage(next, tennisGame, acesOf(2, 1));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(aces(2)).toBeVisible();

  (await events.subscription()).stats(acesOf(3, 2));

  await expect(aces(3)).toBeVisible();
});

test("one event changes the score of both sides", async ({ authenticatedPage: page, next }) => {
  answerGamePage(next, scoredGame(5, pointsScore(9), pointsScore(4)));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(scoreboard(page)).toHaveText(/^Home Team9\D+Away Team4$/);

  (await events.subscription()).change(scoredGame(6, pointsScore(11), pointsScore(8)));

  await expect(scoreboard(page)).toHaveText(/^Home Team11\D+Away Team8$/);
});

test("a first score replaces the matchup", async ({ authenticatedPage: page, next }) => {
  answerGamePage(next, scoredGame(5, null, null));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  await expect(scoreboard(page)).toContainText("Home Team vs Away Team");

  (await events.subscription()).change(scoredGame(6, pointsScore(2), pointsScore(0)));

  await expect(scoreboard(page)).toHaveText(/^Home Team2\D+Away Team0$/);
});

test("an event changes the date, the place, the description and who may see the game", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const main = page.getByRole("main");

  (await events.subscription()).change({
    ...game(6, 11),
    description: "Moved indoors",
    ...startInNewYork("2027-01-15T12:00:00Z"),
    visibility: "PRIVATE",
    place: null,
    court: null,
  });

  await expect(main.getByText("Moved indoors")).toBeVisible();
  await expect(main.getByText(/Jan 15, 2027/)).toBeVisible();
  await expect(main.getByText("Who can see this: Only the people in this game")).toBeVisible();
  await expect(main.getByText(/Test City/)).toHaveCount(0);
});

test("the start of the subscription brings what the page missed", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);

  (await events.subscription()).start(game(7, 13), statsOf(13, 3));

  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, 13)).toBeVisible();
});

test("an error leads to a new subscription, and the page says it is not live meanwhile", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);

  (await events.subscription()).fail("UNAVAILABLE");
  const second = await events.subscription(2);

  await expect(page.getByRole("status").filter({ hasText: NOT_LIVE })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload" })).toHaveCount(0);

  second.start(game(7, 13), statsOf(13, 3));

  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, 13)).toBeVisible();
});

test("an update takes a withdrawn invitation away", async ({
  authenticatedPage: page,
  next,
}) => {
  const planned = {
    ...game(5, 0),
    ...nothingAllowed,
    ...startInNewYork(new Date(Date.now() + 86_400_000).toISOString()),
    gameStatus: "SCHEDULED",
  } satisfies MockGame;
  const invited = {
    ...planned,
    canAnswer: true,
    viewerAthlete: { answer: null, waitingPosition: null, invitedBy: { name: "Olive Park" } },
  } satisfies MockGame;
  answerGamePage(next, invited);
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  const question = page.getByText("Olive Park asks: are you in?");
  await expect(question).toBeVisible();
  const subscription = await events.subscription();

  subscription.change({ ...planned, revision: 6 });

  await expect(question).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I'm in" })).toHaveCount(0);
});

test("after an update the edit form opens with the new details", async ({
  authenticatedPage: page,
  next,
}) => {
  const answers = { ...nothingAllowed, canUpdate: true };
  const open = {
    ...game(5, 9),
    ...answers,
    ...startInNewYork("2026-12-01T12:00:00Z"),
  } satisfies MockGame;
  answerGamePage(next, open);
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  const subscription = await events.subscription();

  subscription.change({
    ...open,
    ...game(6, 11),
    ...answers,
    ...startInNewYork("2027-01-15T12:00:00Z"),
    statEntryMode: "MANAGER_ONLY",
    place: {
      name: "Harbor Gym",
      address: {
        street: null,
        city: "New City",
        state: "NC",
        postalCode: null,
        country: "US",
      },
      coordinates: null,
      venue: null,
    },
  });

  await expect(homeScore(page, 11)).toBeVisible();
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
    sides: [
      mockTeam({ id: "home", name: "Home Team", athletes: mockAthletes(maya), canJoin: true }),
      mockTeam({ id: "away", name: "Away Team", athletes: mockAthletes(noah, olive) }),
    ],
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
    sides: [
      mockTeam({ id: "home", name: "Home Team", athletes: mockAthletes(maya, noah) }),
      mockTeam({ id: "away", name: "Away Team", athletes: mockAthletes(olive), canJoin: true }),
    ],
  });
  (await events.subscription()).change(started);

  await expect(end).toBeVisible();
  await expect(start).toHaveCount(0);
  await expect(joinButtonOf(page, "Home Team")).toHaveCount(0);
  await expect(joinButtonOf(page, "Away Team")).toBeVisible();
});

test("the stats of an athlete who is taken off go, and do not come back with the person", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  subscription.change(game(6, 11, []));
  await expect(homeScore(page, 11)).toBeVisible();
  await expect(points(page, 9)).toHaveCount(0);

  const [home, away] = game(7, 13).sides;
  const athletes = [{ ...home.athletes[0], id: "athlete-new" }];
  subscription.change({ ...game(7, 13), sides: [{ ...home, athletes }, away] });

  await expect(homeScore(page, 13)).toBeVisible();
  await expect(points(page, "no value")).toBeVisible();
});

test("stats deleted on the server go away", async ({ authenticatedPage: page, next }) => {
  const events = await openGame(page, next);

  (await events.subscription()).stats({ BASKETBALL: [] });

  await expect(points(page, "no value")).toBeVisible();
  await expect(points(page, 9)).toHaveCount(0);
});

test("a game the viewer may no longer see becomes a page that is not found", async ({
  authenticatedPage: page,
  next,
}) => {
  const events = await openGame(page, next);
  const subscription = await events.subscription();
  answerMissingGamePage(next);

  subscription.fail("FORBIDDEN");

  await expect(page.getByRole("heading", { name: NOT_AVAILABLE })).toBeVisible();
  await expect(homeScore(page, 9)).toHaveCount(0);
});

test("a silent connection is replaced, and the page says so meanwhile", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.clock.install();
  const events = await openGame(page, next);
  (await events.subscription()).start(game(5, 9), statsOf(9, 1));
  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);

  await page.clock.fastForward(46_000);
  const second = await events.subscription(2);
  await page.clock.fastForward(4_000);
  await expect(page.getByText(NOT_LIVE)).toBeVisible();

  second.start(game(7, 13), statsOf(13, 3));
  await expect(homeScore(page, 13)).toBeVisible();
  await expect(page.getByText(NOT_LIVE)).toHaveCount(0);
});

test("without a first event the page says it is not live, and subscribes again", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.clock.install();
  const events = await openGame(page, next);
  await events.subscription();

  await page.clock.fastForward(11_000);
  await page.clock.fastForward(3_500);

  await expect(page.getByText(NOT_LIVE)).toBeVisible();
  await events.subscription(2);
});

test("when the sign-in has ended the page offers sign in, and keeps the game", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.route("**/api/live-token", (route) => route.fulfill({ json: null }));
  const events = await openGame(page, next);

  await expect(
    page.getByRole("status").filter({ hasText: "Sign in to see live updates" }),
  ).toBeVisible();
  await events.subscription(0);
  await expect(homeScore(page, 9)).toBeVisible();
});

test("a signed-out viewer sees what changed, and is told on a narrow screen when live updates stop", async ({
  unauthenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  answerVisitedGamePage(next, game(5, 9), statsOf(9, 1));
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-live");
  const subscription = await events.subscription();
  subscription.start(game(7, 13), statsOf(13, 3));
  await expect(homeScore(page, 13)).toBeVisible();
  await expect(page.getByText("Live updates have stopped")).toHaveCount(0);

  subscription.fail("BAD_REQUEST");

  const status = page.getByRole("status").filter({ hasText: "Live updates have stopped" });
  await expect(status).toBeVisible();
  const line = status.locator("..");
  await expect(line.getByRole("button", { name: "Sign In" })).toBeInViewport({ ratio: 1 });
  await expect(line.getByRole("button", { name: "Reload" })).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
