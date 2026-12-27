import { GamePageDocument, GamePageViewerDocument } from "@/app/[locale]/game/[id]/game-page.generated";
import {
  SaveSoccerStatsDocument,
  type SaveSoccerStatsMutationVariables,
} from "@/app/[locale]/game/save-stats.generated";
import { withStats } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockSoccerStatsRow } from "../fixtures/mock-data/game-stats";
import { mockGame, mockTeam, mockUserRef, pointsScore } from "../fixtures/mock-data/games";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";
import { expect, test } from "../fixtures/test-fixtures";

test.use({ viewport: { width: 390, height: 844 } });

test("someone counts a goal, shots and a red card of a soccer game on a phone", async ({
  authenticatedPage: page,
  next,
}) => {
  const maya = mockUserRef("user-maya", "Maya Lee");
  let row = mockSoccerStatsRow({
    user: maya,
    goals: 1,
    assists: 2,
    saves: 3,
    shotsOnTarget: 4,
    shots: 4,
    yellowCards: 5,
    redCards: 6,
  });
  const game = mockGame({
    sportType: "SOCCER",
    metadata: {
      __typename: "SoccerGameMetadata",
      soccerFormat: "SEVEN_ON_SEVEN",
      periods: 2,
      minutesPerPeriod: 25,
    },
    gameStatus: "COMPLETE",
    participants: buildConnection([
      mockTeam({ id: "p1", name: "Home", roster: [maya], score: pointsScore(1) }),
      mockTeam({ id: "p2", name: "Away", score: pointsScore(1) }),
    ]),
  });
  const saves: SaveSoccerStatsMutationVariables["input"]["stats"][] = [];
  next.onFetch(
    answer(GamePageDocument, () => ({ data: { game: withStats(game, { SOCCER: [row] }) } })),
  );
  next.onFetch(
    answer(GamePageViewerDocument, () => ({ data: { me: { id: TEST_BACKEND_USER_ID } } })),
  );
  next.onFetch(
    answer(SaveSoccerStatsDocument, ({ input }) => {
      saves.push(input.stats);
      const added = (field: string) =>
        [input.stats]
          .flat()
          .flatMap(({ increments }) => [increments ?? []].flat())
          .reduce((sum, increment) => (increment.field === field ? sum + increment.by : sum), 0);
      row = {
        ...row,
        version: row.version + 1,
        goals: row.goals! + added("GOALS"),
        shotsOnTarget: row.shotsOnTarget! + added("SHOTS_ON_TARGET"),
        shots: row.shots! + added("SHOTS"),
        redCards: row.redCards! + added("RED_CARDS"),
      };
      return {
        data: {
          saveSoccerStats: { __typename: "SaveSoccerStatsResponse" as const, stats: [row] },
        },
      };
    }),
  );
  await page.goto("/en/game/game-1");

  const main = page.getByRole("main");
  await expect(main.getByText("7v7", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Game Rules" }).getByRole("listitem")).toHaveText([
    /^2 halves/,
    "25-minute periods",
  ]);
  const editScore = page.getByRole("button", { name: "Edit Score" });
  await waitUntilLive(editScore);
  await editScore.click();
  await expect(page.getByRole("spinbutton", { name: "Home" })).toHaveValue("1");
  await page.getByRole("button", { name: "Cancel" }).click();

  const grid = page.getByRole("grid", { name: "Home" });
  const cell = (name: string) => grid.getByRole("gridcell", { name, exact: true });
  const add = (stat: string) =>
    page.getByRole("button", { name: `Add 1 to ${stat} for Maya Lee`, exact: true });
  await expect(grid.getByRole("columnheader")).toHaveText([
    "Player",
    "G",
    "A",
    "SV",
    "SOT/SH",
    "YC",
    "RC",
  ]);
  await expect(cell("Maya Lee, Assists, 2")).toBeVisible();
  await expect(cell("Maya Lee, Saves, 3")).toBeVisible();
  await expect(cell("Maya Lee, Yellow cards, 5")).toBeVisible();

  await cell("Maya Lee, Goals, 1").click();
  await add("Goals").click();
  await expect(cell("Maya Lee, Goals, 2")).toBeVisible();
  await expect(page.getByRole("status").getByText("Saved", { exact: true })).toBeVisible();

  await cell("Maya Lee, Shots on target, 4").click();
  await add("Shots on target").click();
  await expect(main.getByText("Shots on target can't be more than Shots.")).toBeVisible();
  await expect(cell("Maya Lee, Shots on target, 5, Not saved")).toBeVisible();
  expect(saves).toHaveLength(1);
  await cell("Maya Lee, Shots, 4").click();
  await add("Shots").click();
  await expect(cell("Maya Lee, Shots on target, 5")).toBeVisible();

  await cell("Maya Lee, Red cards, 6").click();
  await expect(cell("Maya Lee, Red cards, 6")).toBeInViewport({ ratio: 0.95 });
  await add("Red cards").click();
  await expect(cell("Maya Lee, Red cards, 7")).toBeVisible();
  await expect(page.getByRole("status").getByText("Saved", { exact: true })).toBeVisible();

  expect(saves).toEqual([
    [{ userId: maya.id, set: {}, increments: [{ field: "GOALS", by: 1 }] }],
    [
      {
        userId: maya.id,
        set: {},
        increments: expect.arrayContaining([
          { field: "SHOTS_ON_TARGET", by: 1 },
          { field: "SHOTS", by: 1 },
        ]),
      },
    ],
    [{ userId: maya.id, set: {}, increments: [{ field: "RED_CARDS", by: 1 }] }],
  ]);
});
