import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  ConfirmGameResultDocument,
  RecordGameWithoutScoreDocument,
  ReportGameResultDocument,
} from "@/features/game-page/game-score.generated";
import type { ConfirmGameResultInput, ReportGameResultInput } from "@/graphql/inputs.generated";
import { expectToKeepFocus } from "../fixtures/focus";
import { answerGamePage } from "../fixtures/game-answers";
import { serveGameEvents } from "../fixtures/game-events";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import {
  belongsToSeason,
  mockGame,
  mockResult,
  mockTeam,
  type MockGame,
  nothingAllowed,
  pointsScore,
} from "../fixtures/mock-data/games";
import { expect, test } from "../fixtures/test-fixtures";

const noScore = [mockTeam({ id: "reds", name: "Reds" }), mockTeam({ id: "blues", name: "Blues" })];

const scored = (reds: number, blues: number) => [
  mockTeam({ id: "reds", name: "Reds", score: pointsScore(reds) }),
  mockTeam({ id: "blues", name: "Blues", score: pointsScore(blues) }),
];

const totals = (reds: number, blues: number) => [
  { sideId: "reds", total: reds },
  { sideId: "blues", total: blues },
];

const sentBy = (id: "reds" | "blues", isDisputed = false) =>
  mockResult({
    state: "NOT_CONFIRMED",
    waiting: { sentBy: { id }, countsAt: null, isDisputed },
  });

function answerLeagueGame(next: NextFixture, game: Partial<MockGame>) {
  answerGamePage(next, {
    ...nothingAllowed,
    ...belongsToSeason,
    kind: "REGULAR",
    gameStatus: "COMPLETE",
    ...game,
  });
}

test("one captain sends a score, and the other confirms it", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: ReportGameResultInput[] = [];
  const confirmed: ConfirmGameResultInput[] = [];
  const main = page.getByRole("main");

  answerLeagueGame(next, {
    revision: 1,
    sides: noScore,
    result: mockResult({ state: "NOT_CONFIRMED" }),
    canReportResult: true,
  });
  next.onFetch(
    answer(ReportGameResultDocument, ({ input }) => {
      sent.push(input);
      answerLeagueGame(next, {
        revision: 2,
        sides: scored(21, 18),
        result: sentBy("reds"),
        canReportResult: true,
        canWithdrawResult: true,
      });
      return { data: { reportGameResult: { __typename: "ReportGameResultResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-1");
  await expect(main.getByText("No score yet")).toBeVisible();
  const enterScore = page.getByRole("button", { name: "Enter Score" });
  await waitUntilLive(enterScore);
  await enterScore.click();
  await page.getByRole("spinbutton", { name: "Reds" }).fill("21");
  await page.getByRole("spinbutton", { name: "Blues" }).fill("18");
  await page.getByRole("button", { name: "Send Score" }).click();

  await expect(main.getByText("Sent by Reds. Blues have to confirm it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change Score" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Take Back" })).toBeVisible();
  await expect(main.getByText("Winner")).toHaveCount(0);
  expect(sent).toEqual([{ gameId: "game-1", totals: totals(21, 18) }]);

  answerLeagueGame(next, {
    revision: 2,
    sides: scored(21, 18),
    result: sentBy("reds"),
    canReportResult: true,
    canConfirmResult: true,
    canDisputeResult: true,
  });
  next.onFetch(
    answer(ConfirmGameResultDocument, ({ input }) => {
      confirmed.push(input);
      answerLeagueGame(next, {
        revision: 3,
        sides: scored(21, 18),
        result: mockResult(),
      });
      return { data: { confirmGameResult: { __typename: "ConfirmGameResultResponse" as const } } };
    }),
  );
  await page.reload();
  const confirm = page.getByRole("button", { name: "Confirm" });
  await waitUntilLive(confirm);
  await confirm.press("Enter");

  await expect(main.getByText("Final", { exact: true })).toBeVisible();
  await expect(main.getByText("Winner")).toHaveCount(1);
  await expect(confirm).toHaveCount(0);
  await expect(page.locator("#game-status")).toBeFocused();
  expect(confirmed).toEqual([{ gameId: "game-1", totals: totals(21, 18) }]);
});

test("a player of the other team says it is not right, and sends another score", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: ReportGameResultInput[] = [];
  const main = page.getByRole("main");
  answerLeagueGame(next, {
    revision: 1,
    sides: scored(21, 18),
    result: sentBy("reds"),
    canReportResult: true,
    canDisputeResult: true,
  });
  next.onFetch(
    answer(ReportGameResultDocument, ({ input }) => {
      sent.push(input);
      answerLeagueGame(next, {
        revision: 2,
        sides: scored(21, 23),
        result: sentBy("blues", true),
        canReportResult: true,
        canWithdrawResult: true,
      });
      return { data: { reportGameResult: { __typename: "ReportGameResultResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-1");
  const notRight = page.getByRole("button", { name: "Not Right" });
  await waitUntilLive(notRight);
  await expect(page.getByRole("button", { name: "Confirm" })).toHaveCount(0);

  await notRight.click();
  await expect(main.getByText("Reds sent 21–18. You have not sent anything yet.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(notRight).toBeFocused();
  expect(sent).toEqual([]);

  await notRight.click();
  await page.getByRole("spinbutton", { name: "Reds" }).fill("21");
  await page.getByRole("spinbutton", { name: "Blues" }).fill("23");
  await page.getByRole("button", { name: "Send Score" }).click();

  await expect(main.getByText("The teams disagree.")).toBeVisible();
  await expect(main.getByText("23", { exact: true })).toBeVisible();
  expect(sent).toEqual([{ gameId: "game-1", totals: totals(21, 23) }]);
});

test("on a phone of 320 pixels, the word between two scores of three digits covers neither", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  answerLeagueGame(next, { sides: scored(121, 118), result: sentBy("reds") });
  await page.goto("/en/game/game-1");
  const main = page.getByRole("main");
  const word = main.getByText("Not confirmed yet");
  await expect(word).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const [left, between, right] = await Promise.all(
    [main.getByText("121", { exact: true }), word, main.getByText("118", { exact: true })].map(
      async (part) => (await part.boundingBox())!,
    ),
  );
  expect(between.x - (left.x + left.width)).toBeGreaterThanOrEqual(0);
  expect(right.x - (between.x + between.width)).toBeGreaterThanOrEqual(0);
  expect(right.x + right.width).toBeLessThanOrEqual(320);
});

for (const { gameStatus, button, name, message } of [
  {
    gameStatus: "IN_PROGRESS",
    button: "Enter Score",
    name: "Reds",
    message: "Saved. It shows once the game is over.",
  },
  {
    gameStatus: "COMPLETE",
    button: "Enter Result",
    name: "We Just Played",
    message: "OK. No score and no winner.",
  },
] as const) {
  test(`nobody counted in a game that is ${gameStatus}: a page that stays as it was says that it worked`, async ({
    authenticatedPage: page,
    next,
  }) => {
    const game = {
      ...nothingAllowed,
      gameStatus,
      sides: noScore,
      canEnterResult: true,
      canRecordWithoutScore: true,
    };
    answerGamePage(next, { ...game, revision: 1 });
    next.onFetch(
      answer(RecordGameWithoutScoreDocument, () => {
        answerGamePage(next, { ...game, revision: 2 });
        return {
          data: {
            recordGameWithoutScore: { __typename: "RecordGameWithoutScoreResponse" as const },
          },
        };
      }),
    );
    await page.goto("/en/game/game-1");
    const enter = page.getByRole("button", { name: button });
    await waitUntilLive(enter);
    await enter.press("Enter");
    await page.getByRole("button", { name: "Nobody Counted" }).press("Enter");
    const question = page.getByRole("alertdialog", { name: "Who won?" });
    const readAgain = page.waitForResponse(
      (response) => response.request().method() === "POST" && response.url().endsWith("/game-1"),
    );
    await question.getByRole("button", { name }).press("Enter");

    await expect(page.getByText(message).first()).toBeVisible();
    await expect(question).toHaveCount(0);
    await (await readAgain).finished();
    await expectToKeepFocus(enter);
  });
}

test("a score that is taken back closes the question about it, and the keyboard stays in the form", async ({
  authenticatedPage: page,
  next,
}) => {
  const live = await serveGameEvents(page);
  const waiting = {
    ...nothingAllowed,
    ...belongsToSeason,
    kind: "REGULAR" as const,
    gameStatus: "COMPLETE" as const,
    revision: 1,
    sides: scored(21, 18),
    result: sentBy("reds"),
    canReportResult: true,
    canDisputeResult: true,
  };
  answerGamePage(next, waiting);
  await page.goto("/en/game/game-1");
  const events = await live.subscription();
  const notRight = page.getByRole("button", { name: "Not Right" });
  await waitUntilLive(notRight);
  await notRight.press("Enter");
  await page.getByRole("button", { name: "Just Say It's Wrong" }).press("Enter");
  const question = page.getByRole("alertdialog", { name: "Say the score is wrong?" });
  await expect(question.getByRole("textbox")).toBeFocused();

  events.change(
    mockGame({
      ...waiting,
      revision: 2,
      sides: noScore,
      result: mockResult({ state: "NOT_CONFIRMED" }),
      canDisputeResult: false,
    }),
  );

  await expect(question).toHaveCount(0);
  await expectToKeepFocus(page.getByRole("spinbutton", { name: "Reds" }));
});
