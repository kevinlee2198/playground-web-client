import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { SetAlwaysInDocument } from "@/features/group/weekly-game/actions.generated";
import type { GameAnswer } from "@/graphql/enums.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockGroupDate } from "../fixtures/mock-data/group-page";
import { mockComingGame, mockWeeklyGame } from "../fixtures/mock-data/weekly-games";
import { expect, test } from "../fixtures/test-fixtures";

const GROUP = "/en/group/group-1";

test("a member is always in, then not, and sees the games it touches", async ({
  authenticatedPage: page,
  next,
}) => {
  let isAlwaysIn = false;
  let revision = 1;
  const games = [
    { id: "date-1", day: "2031-01-09", own: null as GameAnswer | null },
    { id: "date-2", day: "2031-01-16", own: null as GameAnswer | null },
  ];
  const dates = () =>
    games.map(({ id, day, own }) =>
      mockGroupDate({
        id,
        revision,
        startDate: `${day}T19:00-05:00`,
        viewerAthlete: own && { answer: own, waitingPosition: null, invitedBy: null },
      }),
    );

  answerGroup(next);
  answerGroupGames(next, {
    dates,
    weeklyGames: () => [
      mockWeeklyGame({
        viewerAlwaysIn: isAlwaysIn,
        comingGames: games.map(({ id, day, own }) => mockComingGame(id, day, own, { revision })),
      }),
    ],
  });
  next.onFetch(
    answer(SetAlwaysInDocument, ({ seriesId, alwaysIn }) => {
      expect(seriesId).toBe("series-1");
      isAlwaysIn = alwaysIn;
      if (alwaysIn) for (const game of games) game.own ??= "IN";
      revision += 1;
      return { data: { setAlwaysIn: { __typename: "SetAlwaysInResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(AnswerGameDocument, ({ input }) => {
      const index = games.findIndex(({ id }) => id === input.gameId);
      games[index].own = input.answer;
      revision += 1;
      return {
        data: {
          answerGame: { __typename: "AnswerGameResponse" as const, game: dates()[index] },
        },
      };
    }),
  );
  await page.goto(GROUP);

  const weekly = page.getByRole("region", { name: "Weekly games" });
  await expect(weekly).toContainText("Then every Thursday. Answers open two weeks before.");
  await expect(weekly.getByRole("button")).toHaveCount(0);
  const alwaysIn = weekly.getByRole("switch", { name: "Always in" });
  await waitUntilLive(alwaysIn);
  await alwaysIn.click();

  await expect(weekly).toContainText("You're in on January 9 and January 16.");
  await expect(alwaysIn).toBeChecked();
  const first = page.getByRole("tabpanel", { name: "Next" }).getByRole("listitem").first();
  await expect(first.getByRole("button", { name: "I'm in" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await alwaysIn.click();
  await expect(weekly).toContainText("You're still in on January 9 and January 16.");
  await expect(alwaysIn).not.toBeChecked();

  await first.getByRole("button", { name: "Can't make it" }).click();
  await expect(weekly).toContainText("You're still in on January 16.");
});
