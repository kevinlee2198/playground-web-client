import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { GamePageDocument } from "@/features/game-page/game-page.generated";
import {
  SaveBasketballStatsDocument,
  type SaveBasketballStatsMutationVariables,
} from "@/features/stats/save-stats.generated";
import type { BasketballStatsRowFragment } from "@/features/stats/basketball.generated";
import { withStats } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { mockBasketballStatsRow } from "../fixtures/mock-data/game-stats";
import {
  type MockGame,
  athleteIdOf,
  mockAthletes,
  mockGame,
  mockTeam,
  mockUserRef,
  nothingAllowed,
} from "../fixtures/mock-data/games";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";
import { expect, test } from "../fixtures/test-fixtures";
import { answerViewer } from "../fixtures/viewer-answers";

type Save = SaveBasketballStatsMutationVariables["input"];

const maya = mockUserRef("user-maya", "Maya Lee");
const noor = mockUserRef("user-noor", "Noor Aziz");
const omar = mockUserRef("user-omar", "Omar Diaz");
const nina = mockUserRef("user-nina", "Nina Novak");
const me = mockUserRef(TEST_BACKEND_USER_ID, "Sam Reed");

async function openGame(
  page: Page,
  next: NextFixture,
  rights: Partial<MockGame> = { canEnterStats: true },
) {
  const rows = new Map<string, BasketballStatsRowFragment>([
    [athleteIdOf(maya), mockBasketballStatsRow({ id: "row-maya", athlete: { id: athleteIdOf(maya) }, assists: 7 })],
  ]);
  const game = mockGame({
    id: "game-entry",
    gameStatus: "COMPLETE",
    ...nothingAllowed,
    ...rights,
    sides: [mockTeam({ name: "Home", athletes: mockAthletes(maya, noor, omar, nina, me) })],
  });
  const saves: Save[] = [];
  let pageReads = 0;
  next.onFetch(
    answer(GamePageDocument, () => {
      pageReads += 1;
      return { data: { game: withStats(game, { BASKETBALL: [...rows.values()] }) } };
    }),
  );
  answerViewer(next);
  await page.goto("/en/game/game-entry");
  const grid = page.getByRole("grid", { name: "Home" });

  return {
    grid,
    rows,
    saves,
    pageReads: () => pageReads,
    answerSaves: ({ failures = 0 } = {}) => {
      let left = failures;
      next.onFetch(
        answer(SaveBasketballStatsDocument, ({ input }) => {
          saves.push(input);
          if (left > 0) {
            left -= 1;
            return new Response(null, { status: 500 });
          }
          const stats = [input.stats].flat().map(({ athleteId, set, increments }) => {
            const old = rows.get(athleteId);
            const taps = [increments ?? []].flat().filter(({ field }) => field === "ASSISTS");
            const assists = taps.reduce((sum, { by }) => sum + by, old?.assists ?? 0);
            const row = mockBasketballStatsRow({
              ...old,
              assists,
              ...set,
              id: `row-${athleteId}`,
              version: (old?.version ?? 0) + 1,
              athlete: { id: athleteId },
            });
            rows.set(athleteId, row);
            return row;
          });
          return {
            data: {
              saveBasketballStats: { __typename: "SaveBasketballStatsResponse" as const, stats },
            },
          };
        }),
      );
    },
  };
}

function cell(grid: Locator, name: string) {
  return grid.getByRole("gridcell", { name, exact: true });
}

function field(grid: Locator, name: string) {
  return grid.getByRole("textbox", { name, exact: true });
}

function saved(page: Page) {
  return page.getByRole("status").getByText("Saved", { exact: true });
}

function valuesOf(saves: Save[]) {
  return Object.assign(
    {},
    ...saves.flatMap(({ stats }) => [stats].flat().map(({ athleteId, set }) => ({ [athleteId]: set }))),
  );
}

test("someone types down a column with the keyboard only, and each number is saved", async ({
  authenticatedPage: page,
  next,
}) => {
  const { grid, saves, answerSaves } = await openGame(page, next);
  answerSaves();

  await page.getByRole("button", { name: /^Home/ }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(cell(grid, "Maya Lee, Assists, 7")).toBeFocused();
  for (const number of ["11", "12", "13", "14", "15"]) {
    await page.keyboard.type(number);
    await page.keyboard.press("Enter");
  }

  await expect(cell(grid, "Sam Reed, Assists, 15")).toBeFocused();
  await expect(cell(grid, "Maya Lee, Assists, 11")).toBeVisible();
  await expect(saved(page)).toBeVisible();
  expect(valuesOf(saves)).toEqual({
    [athleteIdOf(maya)]: { assists: 11 },
    [athleteIdOf(noor)]: { assists: 12 },
    [athleteIdOf(omar)]: { assists: 13 },
    [athleteIdOf(nina)]: { assists: 14 },
    [athleteIdOf(me)]: { assists: 15 },
  });
});

test("a number stays when no answer comes, and Retry sends it again", async ({
  authenticatedPage: page,
  next,
}) => {
  const { grid, saves, answerSaves } = await openGame(page, next);
  answerSaves({ failures: 1 });

  await cell(grid, "Maya Lee, Assists, 7").click();
  await page.keyboard.type("8");
  await page.keyboard.press("Enter");
  await expect(cell(grid, "Maya Lee, Assists, 8, Not saved")).toBeVisible();

  await page.getByRole("button", { name: "Try again" }).click();

  await expect(saved(page)).toBeVisible();
  await expect(cell(grid, "Maya Lee, Assists, 8")).toBeVisible();
  await expect(cell(grid, "Noor Aziz, Assists, no value")).toBeFocused();
  expect(saves).toHaveLength(2);
  expect(saves[1]).toEqual(saves[0]);
});

test("a refused − gives way to the true number, also without live updates", async ({
  authenticatedPage: page,
  next,
}) => {
  const { grid, rows } = await openGame(page, next);
  let saves = 0;
  next.onFetch(
    answer(SaveBasketballStatsDocument, () => {
      saves += 1;
      return { data: { saveBasketballStats: { __typename: "RefusedError" as const, reference: "1" } } };
    }),
  );
  await cell(grid, "Maya Lee, Assists, 7").click();
  rows.set(athleteIdOf(maya), { ...rows.get(athleteIdOf(maya))!, version: 1, assists: 0 });

  await page.keyboard.press("-");

  await expect(page.getByText("That's no longer possible. This page now shows the latest.")).toBeVisible();
  await expect(cell(grid, "Maya Lee, Assists, 0")).toBeFocused();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  expect(saves).toBe(1);
});

for (const leave of ["a press on Retry", "Tab"] as const) {
  test(`${leave} from a changed number sends both, and the focus is not lost`, async ({
    authenticatedPage: page,
    next,
  }) => {
    const { grid, saves, answerSaves } = await openGame(page, next);
    answerSaves({ failures: 1 });
    await cell(grid, "Maya Lee, Assists, 7").click();
    await page.keyboard.type("8");
    await page.keyboard.press("Enter");
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await cell(grid, "Sam Reed, Free throws attempted, no value").click();
    await page.keyboard.type("4");

    if (leave === "Tab") await page.keyboard.press("Tab");
    else await retry.click();

    await expect(saved(page)).toBeVisible();
    const last = cell(grid, "Sam Reed, Free throws attempted, 4");
    await expect(last).toBeVisible();
    await expect(page.locator("body")).not.toBeFocused();
    if (leave === "Tab") await expect(last).not.toBeFocused();
    else await expect(last).toBeFocused();
    expect(saves).toHaveLength(3);
    expect(saves[1]).toEqual(saves[0]);
    expect(valuesOf(saves)).toEqual({
      [athleteIdOf(maya)]: { assists: 8 },
      [athleteIdOf(me)]: { freeThrowsAttempted: 4 },
    });
  });
}

test("a save does not read the page again", async ({ authenticatedPage: page, next }) => {
  const { grid, answerSaves, pageReads } = await openGame(page, next);
  answerSaves();
  const reads = pageReads();

  await cell(grid, "Maya Lee, Assists, 7").click();
  await page.keyboard.type("8");
  await page.keyboard.press("Enter");

  await expect(saved(page)).toBeVisible();
  await expect(cell(grid, "Maya Lee, Assists, 8")).toBeVisible();
  expect(reads).toBe(1);
  expect(pageReads()).toBe(1);
});

test("someone who enters their own stats can type only in their own row", async ({
  authenticatedPage: page,
  next,
}) => {
  const { grid, saves, answerSaves } = await openGame(page, next, { canEnterOwnStats: true });
  answerSaves();
  await page.getByRole("button", { name: /^Home/ }).click();

  await cell(grid, "Maya Lee, Assists, 7").click();
  await page.keyboard.type("9");
  await expect(grid.getByRole("textbox")).toHaveCount(0);

  await cell(grid, "Sam Reed, Assists, no value").click();
  await page.keyboard.type("3");
  await page.keyboard.press("Enter");

  await expect(saved(page)).toBeVisible();
  await expect(cell(grid, "Sam Reed, Assists, 3")).toBeFocused();
  expect(valuesOf(saves)).toEqual({ [athleteIdOf(me)]: { assists: 3 } });
});

test.describe("on a touch screen", () => {
  test.skip(({ browserName }) => browserName === "firefox", "Playwright's Firefox has no isMobile");
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });

  test("Next goes on typing in the cell below", async ({ authenticatedPage: page, next }) => {
    const { grid, saves, answerSaves } = await openGame(page, next);
    answerSaves();
    const assists = cell(grid, "Maya Lee, Assists, 7");
    await assists.tap();
    await expect(assists).toBeFocused();
    await assists.tap();
    await expect(field(grid, "Maya Lee, Assists, 7")).toBeFocused();

    await page.keyboard.type("1");
    await page.keyboard.press("Enter");
    await expect(field(grid, "Noor Aziz, Assists, no value")).toBeFocused();
    await page.keyboard.type("2");
    await page.keyboard.press("Enter");

    await expect(field(grid, "Omar Diaz, Assists, no value")).toBeFocused();
    await expect(saved(page)).toBeVisible();
    expect(valuesOf(saves)).toEqual({ [athleteIdOf(maya)]: { assists: 71 }, [athleteIdOf(noor)]: { assists: 2 } });
  });

  test("a tap on another cell goes on typing there", async ({ authenticatedPage: page, next }) => {
    const { grid, saves, answerSaves } = await openGame(page, next);
    answerSaves();
    const assists = cell(grid, "Maya Lee, Assists, 7");
    expect((await assists.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await expect(grid.locator("xpath=..")).toHaveCSS("touch-action", "manipulation");
    await assists.tap();
    await assists.tap();
    await page.keyboard.type("1");

    await cell(grid, "Omar Diaz, Assists, no value").tap();

    await expect(field(grid, "Omar Diaz, Assists, no value")).toBeFocused();
    await expect(saved(page)).toBeVisible();
    expect(valuesOf(saves)).toEqual({ [athleteIdOf(maya)]: { assists: 71 } });
  });

  test("two taps add one: the cell, then +1", async ({ authenticatedPage: page, next }) => {
    const { grid, saves, answerSaves } = await openGame(page, next);
    answerSaves();
    await cell(grid, "Maya Lee, Assists, 7").tap();
    const add = page.getByRole("button", { name: "Add 1 to Assists for Maya Lee" });
    const place = (await add.boundingBox())!;
    expect(place.width).toBeGreaterThanOrEqual(44);
    expect(place.height).toBeGreaterThanOrEqual(44);
    await expect(add.locator("xpath=../../..")).toHaveCSS("touch-action", "manipulation");

    await add.tap();

    const assists = cell(grid, "Maya Lee, Assists, 8");
    await expect(assists).toBeFocused();
    await expect(grid.getByRole("textbox")).toHaveCount(0);
    await expect(saved(page)).toBeVisible();
    expect(saves.map(({ stats }) => stats)).toEqual([
      [{ athleteId: athleteIdOf(maya), set: {}, increments: [{ field: "ASSISTS", by: 1 }] }],
    ]);
  });

  test("+1 while typing ends the typing first, then adds to the typed number", async ({
    authenticatedPage: page,
    next,
  }) => {
    const { grid, saves, answerSaves } = await openGame(page, next);
    answerSaves();
    const assists = cell(grid, "Maya Lee, Assists, 7");
    await assists.tap();
    await assists.tap();
    await page.keyboard.type("1");

    await page.getByRole("button", { name: "Add 1 to Assists for Maya Lee" }).tap();

    await expect(cell(grid, "Maya Lee, Assists, 72")).toBeFocused();
    await expect(saved(page)).toBeVisible();
    expect(saves.map(({ stats }) => stats)).toEqual([
      [{ athleteId: athleteIdOf(maya), set: { assists: 71 }, increments: [] }],
      [{ athleteId: athleteIdOf(maya), set: {}, increments: [{ field: "ASSISTS", by: 1 }] }],
    ]);
  });

  for (const width of [390, 320]) {
    test(`the number and the buttons stay in place while Try again shows, ${width} px wide`, async ({
      authenticatedPage: page,
      next,
    }) => {
      await page.setViewportSize({ width, height: 780 });
      const { grid, answerSaves } = await openGame(page, next);
      answerSaves({ failures: 1 });
      await cell(grid, "Maya Lee, Assists, 7").tap();
      const buttons = ["Take 1 from", "Add 1 to"].map((what) =>
        page.getByRole("button", { name: `${what} Assists for Maya Lee` }),
      );
      const places = () => Promise.all(buttons.map(async (button) => (await button.boundingBox())!.x));
      const before = await places();

      await buttons[1].tap();
      const retry = page.getByRole("button", { name: "Try again" });
      await expect(retry).toBeVisible();

      expect(await places()).toEqual(before);
      const number = page.locator("[aria-live=off]").getByText("8", { exact: true });
      const from = (await number.boundingBox())!;
      const end = (await retry.boundingBox())!;
      expect(from.x).toBeGreaterThanOrEqual(end.x + end.width);
      expect(from.x + from.width).toBeLessThanOrEqual(before[0]);
      expect(await number.evaluate((span) => span.scrollWidth <= span.clientWidth)).toBe(true);
      const name = page.locator("[aria-live=off]").getByText("Maya Lee, Assists,");
      expect((await name.boundingBox())!.x).toBeGreaterThanOrEqual(end.x + end.width);
    });
  }

  test("the header of a pair shows while its first half is typed in", async ({
    authenticatedPage: page,
    next,
  }) => {
    const { grid } = await openGame(page, next);
    const made = cell(grid, "Maya Lee, Free throws made, no value");
    await cell(grid, "Maya Lee, Assists, 7").tap();
    while (!(await made.evaluate((element) => element === document.activeElement))) {
      await page.keyboard.press("ArrowRight");
    }

    await page.keyboard.press("Enter");

    await expect(field(grid, "Maya Lee, Free throws made, no value")).toBeFocused();
    await expect(grid.getByRole("columnheader", { name: "Free throws", exact: true })).toBeInViewport({
      ratio: 0.95,
    });
  });
});
