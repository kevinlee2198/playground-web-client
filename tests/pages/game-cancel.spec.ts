import {
  CancelGameDocument,
  ResumeGameDocument,
} from "@/features/game-page/game-lifecycle.generated";
import { TransferGameOwnershipDocument } from "@/features/game-page/game-editors.generated";
import { GameMembersDocument } from "@/features/game-page/reads/game-members.generated";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { expectToKeepFocus } from "../fixtures/focus";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { mockGameCard } from "../fixtures/mock-data/game-cards";
import {
  mockAnswers,
  mockAthletes,
  mockUserRef,
  nothingAllowed,
  startInNewYork,
  type MockGame,
} from "../fixtures/mock-data/games";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { expect, test } from "../fixtures/test-fixtures";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
const NOTE = "The field is under water";

function game(overrides: Partial<MockGame> = {}): Partial<MockGame> {
  return {
    ...startInNewYork(new Date(Date.now() + TWO_DAYS_MS).toISOString()),
    ...nothingAllowed,
    revision: 1,
    viewerAthlete: { answer: "IN", waitingPosition: null, invitedBy: null },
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

test("an organizer who can't make it still runs the game, and cancels it from there", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const organizer = { canCancel: true, canManageEditors: true };
  const cannotCome = {
    ...organizer,
    revision: 2,
    viewerAthlete: { answer: "OUT" as const, waitingPosition: null, invitedBy: null },
    answers: mockAnswers(),
  };
  answerGamePage(next, game(organizer));
  next.onFetch(
    answer(AnswerGameDocument, () => {
      answerGamePage(next, game({ ...cannotCome, canAnswer: true }));
      return {
        data: {
          answerGame: {
            __typename: "AnswerGameResponse" as const,
            game: {
              ...mockGameCard({ id: "game-1" }),
              ...game(cannotCome),
              answers: cannotCome.answers,
            },
          },
        },
      };
    }),
  );
  next.onFetch(
    answer(CancelGameDocument, () => {
      answerGamePage(next, cancelled({ ...cannotCome, revision: 3, canCancel: false }));
      return { data: { cancelGame: { __typename: "CancelGameResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-1");
  const main = page.getByRole("main");
  const cannot = main.getByRole("button", { name: "Can't make it" });
  const stillRuns = main.getByText("You still run this game", { exact: true });
  const cancel = main.getByRole("button", { name: "Cancel the game" });
  await waitUntilLive(cannot);
  await expect(stillRuns).toHaveCount(0);

  await cannot.press("Enter");

  await expect(stillRuns).toBeVisible();
  await expect(main.getByRole("button", { name: "Manage Editors" })).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);

  await cancel.press("Enter");
  const question = page.getByRole("alertdialog", { name: "Cancel this game?" });
  await question.getByRole("button", { name: "Keep the game" }).press("Enter");
  await expect(question).toHaveCount(0);
  await expectToKeepFocus(cancel);

  await cancel.press("Enter");
  await question.getByRole("button", { name: "Cancel the game" }).press("Enter");

  await expect(main.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(stillRuns).toHaveCount(0);
  await expectToKeepFocus(main.getByRole("button", { name: "More options" }));
});

test("an organizer who can't make it passes the game on from there", async ({
  authenticatedPage: page,
  next,
}) => {
  const cannotCome = { viewerAthlete: { answer: "OUT" as const, waitingPosition: null, invitedBy: null } };
  answerGamePage(next, game({ ...cannotCome, canCancel: true, canManageEditors: true }));
  next.onFetch(
    answer(GameMembersDocument, () => ({
      data: {
        game: {
          members: {
            edges: [
              {
                node: {
                  id: "member-1",
                  role: "EDITOR" as const,
                  user: {
                    id: "user-erin",
                    username: "erin",
                    firstName: null,
                    lastName: null,
                    displayName: "Erin Editor",
                  },
                },
              },
            ],
          },
        },
      },
    })),
  );
  next.onFetch(
    answer(TransferGameOwnershipDocument, () => {
      answerGamePage(next, game({ ...cannotCome, revision: 2, canCancel: true }));
      return {
        data: { transferGameOwnership: { __typename: "TransferGameOwnershipResponse" as const } },
      };
    }),
  );
  await page.goto("/en/game/game-1");
  const main = page.getByRole("main");
  const editors = main.getByRole("button", { name: "Manage Editors" });
  await waitUntilLive(editors);

  await editors.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Manage Editors" });
  await dialog.getByRole("button", { name: "Transfer Ownership" }).press("Enter");
  await page
    .getByRole("alertdialog", { name: "Transfer Ownership" })
    .getByRole("button", { name: "Transfer Ownership" })
    .press("Enter");

  await expect(dialog).toHaveCount(0);
  await expect(editors).toHaveCount(0);
  await expect(main.getByText("You still run this game", { exact: true })).toBeVisible();
  await expectToKeepFocus(main.getByRole("button", { name: "More options" }));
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
