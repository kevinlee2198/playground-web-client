import type { NextFixture } from "next/experimental/testmode/playwright";
import type { Page } from "@playwright/test";
import { GamesDocument } from "@/features/find-games/reads/games.generated";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { NotAnsweredDocument } from "@/features/game-page/reads/not-answered.generated";
import { GuestsDocument } from "@/features/game-page/reads/guests.generated";
import { AddAthleteDocument } from "@/features/game-page/game-participants.generated";
import { answerGamePage, answerVisitedGamePage } from "../fixtures/game-answers";
import { expectToKeepFocus } from "../fixtures/focus";
import { answer } from "../fixtures/graphql-mock";
import { hydrationErrors } from "../fixtures/hydration-errors";
import { mockGameCard, mockGameList } from "../fixtures/mock-data/game-cards";
import {
  belongsToGroup,
  mockAnswers,
  mockAthletes,
  mockGuest,
  mockTeam,
  mockUserRef,
  nothingAllowed,
  startInNewYork,
  type MockGame,
} from "../fixtures/mock-data/games";
import { expect, test } from "../fixtures/test-fixtures";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";
import { waitUntilLive } from "../fixtures/live-control";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const inTwoDays = () => startInNewYork(new Date(Date.now() + TWO_DAYS_MS).toISOString());

const me = mockUserRef(TEST_BACKEND_USER_ID, "Test Player");
const bob = mockUserRef("user-bob", "Bob Example");
const cat = mockUserRef("user-cat", "Cat Example");

const count = (inCount: number) => ({ in: inCount, notAnswered: null, cannot: null });

function pickup(overrides: Partial<MockGame> = {}): Partial<MockGame> {
  return {
    ...inTwoDays(),
    ...nothingAllowed,
    canAnswer: true,
    revision: 1,
    sides: [],
    places: 2,
    answers: mockAnswers({ count: count(1), withoutSide: mockAthletes(bob) }),
    ...overrides,
  };
}

const amIn = () =>
  pickup({
    canAnswer: false,
    revision: 2,
    viewerAthlete: { answer: "IN", waitingPosition: null },
    answers: mockAnswers({ count: count(2), withoutSide: mockAthletes(bob, me) }),
  });

const full = () =>
  pickup({ answers: mockAnswers({ count: count(2), withoutSide: mockAthletes(bob, cat) }) });

const waiting = () =>
  pickup({
    revision: 2,
    viewerAthlete: { answer: "WAITING", waitingPosition: 1 },
    answers: mockAnswers({
      count: count(2),
      waitingCount: 1,
      withoutSide: mockAthletes(bob, cat),
      waiting: mockAthletes(me),
    }),
  });

function answerWith(next: NextFixture, said: "IN" | "OUT", after: Partial<MockGame>) {
  next.onFetch(
    answer(AnswerGameDocument, ({ input }) => {
      expect(input).toEqual({ gameId: "game-1", answer: said, token: null });
      answerGamePage(next, after);
      const card = mockGameCard({ id: "game-1" });
      return {
        data: {
          answerGame: { __typename: "AnswerGameResponse" as const, game: { ...card, ...after } },
        },
      };
    }),
  );
}

const panel = (page: Page) => page.getByRole("region", { name: "Are you in?" });

async function openGame(page: Page) {
  await page.goto("/en/game/game-1");
  await waitUntilLive(panel(page).getByRole("button").first());
}

test("somebody says I'm in, and is on the list", async ({ authenticatedPage: page, next }) => {
  answerGamePage(next, pickup());
  answerWith(next, "IN", amIn());
  await openGame(page);
  await expect(panel(page).getByText("1 of 2 in")).toBeVisible();

  await panel(page).getByRole("button", { name: "I'm in" }).click();

  await expect(panel(page).getByRole("button", { name: "I'm in" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(panel(page).getByRole("button", { name: "Can't make it" })).toBeVisible();
  await expect(panel(page).getByText("Full: 2 of 2")).toBeVisible();
  await expect(page.getByRole("region", { name: "In", exact: true }).getByText("Test Player")).toBeVisible();
});

test("a full game puts somebody on the waiting list, on a phone and with the keyboard alone", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  answerGamePage(next, full());
  answerWith(next, "IN", waiting());
  await openGame(page);

  await panel(page).getByRole("button", { name: "Join the waiting list" }).focus();
  await page.keyboard.press("Enter");

  const marked = panel(page).getByRole("button", { name: "On the waiting list" });
  await expect(marked).toHaveAttribute("aria-pressed", "true");
  await expect(marked).toBeFocused();
  await expect(panel(page).getByRole("status")).toContainText("You're 1st in line.");
  await expect(panel(page).getByRole("status")).toContainText(
    "After that, the first to press gets it.",
  );
  await expect(page.getByRole("region", { name: "Waiting" }).getByText("Test Player")).toBeVisible();

  await page.keyboard.press("Tab");
  await expect(panel(page).getByRole("button", { name: "Can't make it" })).toBeFocused();
  const box = await marked.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});

test("somebody whose place is wanted is asked before giving it up", async ({
  authenticatedPage: page,
  next,
}) => {
  const wanted = amIn();
  wanted.answers = {
    ...wanted.answers!,
    waitingCount: 2,
    waiting: mockAthletes(cat, mockUserRef("user-dan", "Dan Example")),
  };
  answerGamePage(next, wanted);
  answerWith(
    next,
    "OUT",
    pickup({ revision: 3, viewerAthlete: { answer: "OUT", waitingPosition: null } }),
  );
  await openGame(page);
  const cannot = panel(page).getByRole("button", { name: "Can't make it" });

  await cannot.click();
  const question = page.getByRole("alertdialog", { name: "Give up your place?" });
  await expect(question).toContainText("2 people are waiting.");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(cannot).toBeFocused();

  await cannot.click();
  await question.getByRole("button", { name: "Can't make it" }).click();
  await expect(cannot).toHaveAttribute("aria-pressed", "true");
});

test("a game cancelled in the meantime says so and stops asking", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, pickup());
  next.onFetch(
    answer(AnswerGameDocument, () => {
      answerGamePage(next, pickup({ revision: 2, gameStatus: "CANCELLED", canAnswer: false }));
      return {
        data: { answerGame: { __typename: "RefusedError" as const, reference: "reference-1" } },
      };
    }),
  );
  await openGame(page);

  await panel(page).getByRole("button", { name: "I'm in" }).click();

  await expect(
    page.getByText("That's no longer possible. This page now shows the latest."),
  ).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test("a visitor is asked to sign in to answer", async ({ unauthenticatedPage: page, next }) => {
  answerVisitedGamePage(next, pickup());
  await page.goto("/en/game/game-1");
  await expect(panel(page).getByRole("button")).toHaveText(["Sign in to answer"]);
  await expect(panel(page).getByText("1 of 2 in")).toBeVisible();
});

test("a game that starts between the server's clock and the browser's opens without an error", async ({
  unauthenticatedPage: page,
  next,
}) => {
  const errors = hydrationErrors(page);
  const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);
  await page.clock.install({ time: inMinutes(10) });
  answerVisitedGamePage(next, pickup(startInNewYork(inMinutes(5).toISOString())));
  const readAgain = page.waitForResponse(
    (response) => response.request().headers().rsc === "1" && response.url().includes("/game/game-1"),
  );

  const drawn = await page.goto("/en/game/game-1");

  expect(await drawn!.text()).toContain('aria-label="Are you in?"');
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  await (await readAgain).finished();
  await expect(page.getByRole("heading", { name: "Participants" })).toBeVisible();
});

test("a visitor reads who is in, on a team and without one", async ({
  unauthenticatedPage: page,
  next,
}) => {
  answerVisitedGamePage(
    next,
    pickup({
      places: 10,
      sides: [
        mockTeam({ id: "side-1", name: "Reds", athletes: mockAthletes(bob) }),
        mockTeam({ id: "side-2", name: "Blues", athletes: mockAthletes(mockGuest("Gus")) }),
      ],
      answers: mockAnswers({ count: count(3), withoutSide: mockAthletes(cat) }),
    }),
  );
  await page.goto("/en/game/game-1");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { name: "Participants" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Bob Example" })).toHaveAttribute(
    "href",
    "/en/user/bob",
  );
  await expect(main.getByText("Gus", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "No team yet" }).getByRole("link", { name: "Cat Example" }),
  ).toBeVisible();
  await expect(main.getByRole("button", { name: /join|leave|take|options for|add team/i })).toHaveCount(0);
});

test("the members who have not answered can be read again after a failure", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(
    next,
    pickup({
      ...belongsToGroup,
      answers: mockAnswers({ count: { in: 0, notAnswered: 1, cannot: 0 } }),
    }),
  );
  next.onFetch(answer(NotAnsweredDocument, () => new Response(null, { status: 500 })));
  await openGame(page);
  const list = page.getByRole("region", { name: "Not answered" });
  const retry = list.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();

  next.onFetch(
    answer(NotAnsweredDocument, () => ({
      data: {
        game: {
          answers: {
            notAnswered: {
              edges: [{ node: { id: "member-1", person: { name: "Bob Example", user: bob } } }],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          },
        },
      },
    })),
  );
  await retry.click();

  await expect(list.getByText("Bob Example")).toBeVisible();
});

test("a player brings somebody to the last place", async ({ authenticatedPage: page, next }) => {
  const game = { ...amIn(), places: 3, canBringGuest: true };
  answerGamePage(next, game);
  next.onFetch(
    answer(GuestsDocument, () => ({
      data: { me: { guests: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } } } },
    })),
  );
  next.onFetch(
    answer(AddAthleteDocument, ({ input }) => {
      expect(input).toEqual({
        requestId: expect.any(String),
        gameId: "game-1",
        athlete: { guestName: "Gus" },
      });
      answerGamePage(next, {
        ...game,
        revision: 3,
        canBringGuest: false,
        answers: mockAnswers({
          count: count(3),
          withoutSide: mockAthletes(bob, me, { name: "Gus", user: null }),
        }),
      });
      return { data: { addAthlete: { __typename: "AddAthleteResponse" as const } } };
    }),
  );
  await openGame(page);

  await panel(page).getByRole("button", { name: "Bring somebody" }).click();
  const dialog = page.getByRole("dialog", { name: "Bring somebody" });
  await dialog.getByLabel("Name").fill("Gus");
  await dialog.getByRole("button", { name: "Bring", exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "In", exact: true }).getByText("Gus"),
  ).toBeVisible();
  await expectToKeepFocus(page.locator("#participants-title"));
});

test("somebody answers on a card without leaving the list, and the card still opens the game", async ({
  authenticatedPage: page,
  next,
}) => {
  const asked = { ...belongsToGroup, places: 10 };
  next.onFetch(
    answer(GamesDocument, () => ({
      data: {
        games: mockGameList([
          mockGameCard({
            id: "game-1",
            ...inTwoDays(),
            ...asked,
            answers: { count: { in: 6 }, waitingCount: 0 },
          }),
        ]),
      },
    })),
  );
  answerWith(
    next,
    "IN",
    pickup({
      ...asked,
      revision: 2,
      viewerAthlete: { answer: "IN", waitingPosition: null },
      answers: mockAnswers({ count: count(7) }),
    }),
  );
  await page.goto("/en/games");
  const main = page.getByRole("main");
  const coming = main.getByRole("button", { name: "I'm in" });
  await waitUntilLive(coming);
  await expect(main.getByText("6 of 10 in")).toBeVisible();

  await coming.click();

  await expect(main.getByText("7 of 10 in")).toBeVisible();
  await expect(coming).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/en\/games$/);

  await main.locator('a[href="/en/game/game-1"]').click();
  await expect(page).toHaveURL(/\/en\/game\/game-1$/);
  await expect(panel(page)).toBeVisible();
});
