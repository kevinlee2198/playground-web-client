import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { answerGamePage } from "../fixtures/game-answers";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockBasketballStatsRow } from "../fixtures/mock-data/game-stats";
import { mockGameViewerCan, mockTeam, mockUserRef } from "../fixtures/mock-data/games";
import { test, expect } from "../fixtures/test-fixtures";

const maya = mockUserRef("user-maya", "Maya Lee");
const noor = mockUserRef("user-noor", "Noor Aziz");
const omar = mockUserRef("user-omar", "Omar Diaz");
const longName = mockUserRef("user-long", "Bartholomew Featherstonehaugh-Cholmondeley");

async function openBasketball(page: Page, next: NextFixture, third = longName) {
  answerGamePage(
    next,
    {
      id: "game-grid",
      gameStatus: "COMPLETE",
      viewerCan: mockGameViewerCan({ enterStats: true }),
      participants: buildConnection([mockTeam({ name: "Home", roster: [maya, noor, third] })]),
    },
    {
      BASKETBALL: [
        mockBasketballStatsRow({
          id: "1",
          user: maya,
          points: 10,
          fieldGoalsMade: 4,
          fieldGoalsAttempted: 11,
          freeThrowsMade: 3,
          freeThrowsAttempted: 5,
        }),
        mockBasketballStatsRow({
          id: "2",
          user: noor,
          points: 30,
          fieldGoalsMade: 12,
          fieldGoalsAttempted: 20,
        }),
      ],
    },
  );
  await page.goto("/en/game/game-grid");
  const grid = page.getByRole("grid", { name: "Home" });
  await expect(grid).toBeVisible();
  return grid;
}

async function openFootball(page: Page, next: NextFixture) {
  const roster = Array.from({ length: 60 }, (_, i) =>
    mockUserRef(`user-${i + 1}`, `Player ${i + 1}`),
  );
  answerGamePage(next, {
    id: "game-football",
    sportType: "FOOTBALL",
    metadata: { __typename: "FootballGameMetadata", footballFormat: "AMERICAN_FOOTBALL", periods: 4 },
    gameStatus: "COMPLETE",
    viewerCan: mockGameViewerCan({ enterStats: true }),
    participants: buildConnection([mockTeam({ name: "Home", roster })]),
  });
  await page.goto("/en/game/game-football");
  const grid = page.getByRole("grid", { name: "Offense Home" });
  await expect(grid).toBeVisible();
  return grid;
}

function firstPlayer(grid: Locator) {
  return grid.getByRole("rowheader").first();
}

async function expectUncovered(cell: Locator) {
  await expect(cell).toBeFocused();
  await expect(cell).toBeInViewport({ ratio: 0.95 });
  const covered = await cell.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    return [
      [left + 2, y],
      [right - 2, y],
      [x, top + 2],
      [x, bottom - 2],
    ].some(([x, y]) => !element.contains(document.elementFromPoint(x, y)));
  });
  expect(covered).toBe(false);
}

test("the keyboard walks across a pair and the header, and sorts", async ({
  authenticatedPage: page,
  next,
}) => {
  const grid = await openBasketball(page, next);
  await expect(page.locator("body")).toBeFocused();

  await page.getByRole("button", { name: /^Home/ }).focus();
  await page.keyboard.press("Tab");
  await expect(firstPlayer(grid)).toBeFocused();
  await expect(firstPlayer(grid)).toContainText("Noor Aziz");

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expectUncovered(
    grid.getByRole("gridcell", { name: "Maya Lee, Free throws attempted, 5" }),
  );
  await page.keyboard.press("ArrowLeft");
  await expectUncovered(grid.getByRole("gridcell", { name: "Maya Lee, Free throws made, 3" }));

  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  const sort = grid.getByRole("button", { name: "Sort by Points" });
  await expect(sort).toBeFocused();
  const points = grid.getByRole("columnheader", { name: "Points" });
  await expect(points).toHaveAttribute("aria-sort", "descending");

  for (const [key, direction, first] of [
    ["Enter", "ascending", "Maya Lee"],
    [" ", "descending", "Noor Aziz"],
  ]) {
    await page.keyboard.press(key);
    await expect(points).toHaveAttribute("aria-sort", direction);
    await expect(firstPlayer(grid)).toContainText(first);
    await expect(sort).toBeFocused();
  }

  await page.keyboard.press("Tab");
  await expect(grid.locator(":focus")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(sort).toBeFocused();
});

test("clicking a sort header leaves the focus on the same player and stat", async ({
  authenticatedPage: page,
  next,
}) => {
  const grid = await openBasketball(page, next);
  const cell = grid.getByRole("gridcell", { name: "Noor Aziz, Points, 30" });
  await cell.click();
  await expect(cell).toBeFocused();

  await grid.getByRole("button", { name: "Sort by Points" }).click();

  await expect(firstPlayer(grid)).toContainText("Maya Lee");
  await expect(cell).toBeFocused();
});

test("the header and the names stay visible and never cover the active cell", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 700, height: 700 });
  const grid = await openFootball(page, next);
  const player = grid.getByRole("columnheader", { name: "Player" });
  const nameCell = (n: number) =>
    grid.getByRole("rowheader", { name: `Player ${n}`, exact: true });

  await firstPlayer(grid).focus();
  await page.keyboard.press("Control+End");
  await expectUncovered(
    grid.getByRole("gridcell", { name: "Player 60, Fumbles lost, no value" }),
  );
  await expect(player).toBeInViewport({ ratio: 1 });
  await expect(nameCell(60)).toBeInViewport({ ratio: 0.95 });

  for (let column = 0; column < 13; column++) await page.keyboard.press("ArrowLeft");
  await expectUncovered(
    grid.getByRole("gridcell", { name: "Player 60, Passing yards, no value" }),
  );

  await page.keyboard.press("PageUp");
  await expect(nameCell(60).locator("xpath=..").locator(":focus")).toHaveCount(0);
  for (let row = 0; row < 25; row++) await page.keyboard.press("ArrowUp");
  await expectUncovered(grid.locator(":focus"));
  await expect(player).toBeInViewport({ ratio: 1 });
});

test("a football team of 60 has every player in every section", async ({
  authenticatedPage: page,
  next,
}) => {
  await openFootball(page, next);

  for (const section of ["Offense", "Defense", "Special Teams"]) {
    await expect(
      page.getByRole("grid", { name: `${section} Home` }).getByRole("rowheader"),
    ).toHaveCount(60);
  }
});

test("only the grid scrolls sideways on a narrow screen", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const grid = await openBasketball(page, next, omar);
  await firstPlayer(grid).focus();
  await page.keyboard.press("End");

  await expectUncovered(grid.locator(":focus"));
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("full names show on keyboard focus and on hover, names only when shortened", async ({
  authenticatedPage: page,
  next,
}) => {
  const grid = await openBasketball(page, next);
  const tooltip = page.locator("[data-slot=tooltip-content]");

  await firstPlayer(grid).focus();
  await page.keyboard.press("ArrowDown");
  await expect(firstPlayer(grid)).not.toBeFocused();
  await expect(tooltip).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(tooltip).toHaveText(longName.displayName);
  await page.keyboard.press("ArrowUp");
  await expect(tooltip).toHaveCount(0);

  await page.keyboard.press("Control+Home");
  await expect(tooltip).toHaveCount(0);
  for (let column = 0; column < 4; column++) await page.keyboard.press("ArrowRight");
  await expect(tooltip).toHaveText("Offensive rebounds");
  await page.keyboard.press("ArrowLeft");
  await expect(tooltip).toHaveText("Rebounds");

  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await grid.getByRole("columnheader", { name: "Turnovers" }).hover();
  await expect(tooltip).toHaveText("Turnovers");
});

test.describe("on a touch screen", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Real touches need the Chrome protocol");
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });

  test("a long press shows the full name without sorting, and a tap sorts", async ({
    authenticatedPage: page,
    next,
  }) => {
    const grid = await openBasketball(page, next);
    const tooltip = page.locator("[data-slot=tooltip-content]");
    const points = grid.getByRole("columnheader", { name: "Points" });
    const sort = grid.getByRole("button", { name: "Sort by Points" });
    await sort.scrollIntoViewIfNeeded();
    const box = (await sort.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);

    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    await expect(tooltip).toHaveText("Points");
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(300);
    await expect(tooltip).toHaveText("Points");
    await expect(points).toHaveAttribute("aria-sort", "descending");

    await sort.tap();
    await expect(points).toHaveAttribute("aria-sort", "ascending");
    await expect(tooltip).toHaveCount(0);
  });
});
