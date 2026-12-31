import {
  CancelGameDocument,
  ResumeGameDocument,
} from "@/features/game-page/game-lifecycle.generated";
import { expectToKeepFocus } from "../fixtures/focus";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import {
  mockAnswers,
  mockAthletes,
  mockUserRef,
  nothingAllowed,
  startInNewYork,
  type MockGame,
} from "../fixtures/mock-data/games";
import { expect, test } from "../fixtures/test-fixtures";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const NOTE = "The field is under water";

function game(overrides: Partial<MockGame> = {}): Partial<MockGame> {
  return {
    ...startInNewYork(new Date(Date.now() + TWO_DAYS_MS).toISOString()),
    ...nothingAllowed,
    revision: 1,
    viewerAthlete: { answer: "IN", waitingPosition: null },
    answers: mockAnswers({
      count: { in: 1, notAnswered: null, cannot: null },
      withoutSide: mockAthletes(mockUserRef(TEST_BACKEND_USER_ID, "Test Player")),
    }),
    ...overrides,
  };
}

const cancelled = (overrides: Partial<MockGame> = {}) =>
  game({ revision: 2, gameStatus: "CANCELLED", cancelNote: NOTE, ...overrides });

test("an organizer cancels a game with a note, and puts it on after all", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  answerGamePage(next, game({ canCancel: true }));
  next.onFetch(
    answer(CancelGameDocument, ({ input }) => {
      expect(input).toEqual({ gameId: "game-1", note: NOTE });
      answerGamePage(next, cancelled({ canResume: true }));
      return { data: { cancelGame: { __typename: "CancelGameResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(ResumeGameDocument, ({ input }) => {
      expect(input).toEqual({ gameId: "game-1" });
      answerGamePage(next, game({ revision: 3, canCancel: true }));
      return { data: { resumeGame: { __typename: "ResumeGameResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-1");
  const main = page.getByRole("main");
  const answers = page.getByRole("region", { name: "Are you in?" });
  const menu = main.getByRole("button", { name: "More options" });
  await waitUntilLive(menu);
  await expect(answers).toBeVisible();

  await menu.press("Enter");
  await page.getByRole("menuitem", { name: "Cancel the game" }).press("Enter");
  const question = page.getByRole("alertdialog", { name: "Cancel this game?" });
  await question.getByRole("textbox", { name: "Why? (optional)" }).fill(NOTE);
  await question.getByRole("button", { name: "Cancel the game" }).press("Enter");

  await expect(question).toHaveCount(0);
  await expect(main.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(main.getByText(NOTE)).toBeVisible();
  await expect(main.getByText("Test Player")).toBeVisible();
  await expect(answers).toHaveCount(0);
  await expectToKeepFocus(menu);

  await main.getByRole("button", { name: "It's on after all" }).press("Enter");

  await expect(answers.getByRole("button", { name: "I'm in" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(main.getByText(NOTE)).toHaveCount(0);
  await expectToKeepFocus(main.getByText("Upcoming", { exact: true }));
});

test("somebody who only plays is offered neither, and reads the note", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, game());
  await page.goto("/en/game/game-1");
  const menu = page.getByRole("main").getByRole("button", { name: "More options" });
  await waitUntilLive(menu);
  await menu.click();
  await expect(page.getByRole("menuitem")).toHaveText(["Report"]);

  answerGamePage(next, cancelled());
  await page.reload();

  await expect(page.getByRole("main").getByText(NOTE)).toBeVisible();
  await expect(page.getByRole("button", { name: "It's on after all" })).toHaveCount(0);
});
