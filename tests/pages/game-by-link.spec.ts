import type { NextFixture } from "next/experimental/testmode/playwright";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { GamePageDocument } from "@/features/game-page/game-page.generated";
import { withStats } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { mockGameCard } from "../fixtures/mock-data/game-cards";
import {
  MADE_UP_TOKEN,
  mockAnswers,
  mockAthletes,
  mockGame,
  mockUserRef,
  nameless,
  nothingAllowed,
  startInNewYork,
  type MockGame,
} from "../fixtures/mock-data/games";
import { letKeycloakAnswer, signIn } from "../fixtures/sign-in";
import { NOT_AVAILABLE } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";
import { answerViewer } from "../fixtures/viewer-answers";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const ADDRESS = `/en/game/game-1?token=${MADE_UP_TOKEN}`;

const bob = mockUserRef("user-bob", "Bob Example");
const me = mockUserRef(TEST_BACKEND_USER_ID, "Test Player");

function linkGame(overrides: Partial<MockGame> = {}): Partial<MockGame> {
  return {
    ...startInNewYork(new Date(Date.now() + TWO_DAYS_MS).toISOString()),
    ...nothingAllowed,
    visibility: "LINK",
    shareToken: MADE_UP_TOKEN,
    canAnswer: true,
    revision: 1,
    sides: [],
    places: 8,
    ...overrides,
  };
}

const count = (inCount: number) => ({ in: inCount, notAnswered: null, cannot: null });

function answerByToken(next: NextFixture, game: Partial<MockGame>) {
  next.onFetch(
    answer(GamePageDocument, ({ token }) => ({
      data: { game: token === MADE_UP_TOKEN ? withStats(mockGame(game), {}) : null },
    })),
  );
}

test("somebody opens a shared link, signs in, comes back to it and joins", async ({
  unauthenticatedPage: page,
  next,
}) => {
  letKeycloakAnswer(next);
  const withoutNames = mockAthletes(bob).map((athlete) => ({ ...athlete, person: nameless }));
  answerByToken(
    next,
    linkGame({ answers: mockAnswers({ count: count(1), withoutSide: withoutNames }) }),
  );
  await page.goto(ADDRESS);
  const main = page.getByRole("main");
  const panel = page.getByRole("region", { name: "Are you in?" });
  await expect(main.getByText("Sign in to see who is in.")).toBeVisible();
  await expect(main.getByText("Guest", { exact: true })).toHaveCount(0);
  await expect(main.getByText("Athlete", { exact: true })).toHaveCount(0);
  await expect(page).toHaveTitle("Basketball Game | Playground");

  answerViewer(next);
  answerByToken(
    next,
    linkGame({ answers: mockAnswers({ count: count(1), withoutSide: mockAthletes(bob) }) }),
  );
  const leaving = page.waitForRequest((request) => request.url().includes("/openid-connect/auth?"));
  await waitUntilLive(panel.getByRole("button"));
  await signIn(page, panel);

  const authorize = await leaving;
  const sent = [authorize.url(), (await authorize.headerValue("referer")) ?? ""];
  expect(sent.some((text) => text.includes(MADE_UP_TOKEN))).toBe(false);
  await expect(page).toHaveURL(({ pathname, search }) => pathname + search === ADDRESS);
  await expect(main.getByRole("link", { name: "Bob Example" })).toBeVisible();

  const joined = linkGame({
    canAnswer: false,
    revision: 2,
    viewerAthlete: { answer: "IN", waitingPosition: null, invitedBy: null },
    answers: mockAnswers({ count: count(2), withoutSide: mockAthletes(bob, me) }),
  });
  next.onFetch(
    answer(AnswerGameDocument, ({ input }) => {
      expect(input).toEqual({ gameId: "game-1", answer: "IN", token: MADE_UP_TOKEN });
      answerByToken(next, joined);
      const card = { ...mockGameCard({ id: "game-1" }), answers: mockAnswers() };
      return {
        data: {
          answerGame: { __typename: "AnswerGameResponse" as const, game: { ...card, ...joined } },
        },
      };
    }),
  );
  const coming = panel.getByRole("button", { name: "I'm in" });
  await waitUntilLive(coming);
  await coming.click();

  await expect(coming).toHaveAttribute("aria-pressed", "true");
  await expect(main.getByRole("link", { name: "Test Player" })).toBeVisible();
});

test("a link that is wrong looks like a game that does not exist", async ({
  unauthenticatedPage: page,
  next,
}) => {
  answerByToken(next, linkGame());

  await page.goto("/en/game/game-1?token=not-this-one");

  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: NOT_AVAILABLE }),
  ).toBeVisible();
  await expect(main.getByRole("button", { name: "Sign In" })).toBeVisible();
  await expect(page).toHaveTitle("Playground");
});
