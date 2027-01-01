import type { Locator } from "@playwright/test";
import { test, expect } from "../fixtures/test-fixtures";
import { answerGamePage } from "../fixtures/game-answers";
import { waitUntilLive } from "../fixtures/live-control";
import {
  mockLoggedGame,
  mockSingles,
  mockUserRef,
  nothingAllowed,
} from "../fixtures/mock-data/games";

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("element has no box");
  return rect;
}

for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
  test.describe(`logged game page in ${zone}`, () => {
    test.use({ timezoneId: zone });

    test("shows Played and Recorded by, with no time", async ({
      authenticatedPage,
      next,
    }) => {
      answerGamePage(next, mockLoggedGame());
      await authenticatedPage.goto("/en/game/game-logged-1");

      await expect(
        authenticatedPage.getByText("Played Sunday, Nov 22, 2026"),
      ).toBeVisible();
      await expect(
        authenticatedPage.locator('time[datetime="2026-11-22"]'),
      ).toHaveText("Sunday, Nov 22, 2026");
      await expect(
        authenticatedPage.getByRole("link", { name: "@dev" }),
      ).toHaveAttribute("href", "/en/user/dev");
      await expect(authenticatedPage.locator("main")).not.toContainText(
        /12:00/,
      );
    });
  });
}

test("owner sees the matchup and No score recorded, and can add the score", async ({
  authenticatedPage,
  next,
}) => {
  answerGamePage(next, mockLoggedGame());
  await authenticatedPage.goto("/en/game/game-logged-1");

  await expect(
    authenticatedPage.getByText("Alice Example vs Bob Example"),
  ).toBeVisible();
  await expect(authenticatedPage.getByText("No score recorded")).toBeVisible();
  const addButton = authenticatedPage.getByRole("button", { name: "Add Score" });
  await waitUntilLive(addButton);
  await addButton.click();
  await expect(
    authenticatedPage.getByRole("spinbutton", { name: "Alice Example, Set 1" }),
  ).toBeFocused();
});

test("the note keeps its lines", async ({ authenticatedPage: page, next }) => {
  const note = "Rain in the third.\nWe finished under the bridge.";
  answerGamePage(next, mockLoggedGame({ description: note }));
  await page.goto("/en/game/game-logged-1");

  const shown = page.getByText("Rain in the third.");
  await expect(shown).toBeVisible();
  expect(await shown.innerText()).toBe(note);
});

test("a non-member sees No score recorded",async ({
  authenticatedPage,
  next,
}) => {
  answerGamePage(next, mockLoggedGame(nothingAllowed));
  await authenticatedPage.goto("/en/game/game-logged-1");

  await expect(authenticatedPage.getByText("No score recorded")).toBeVisible();
  await expect(
    authenticatedPage.getByRole("button", { name: "Add Score" }),
  ).toHaveCount(0);
});

test.describe("logged game page on a 320px-wide phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("stacks Played over Recorded by and keeps long names inside the hero", async ({
    authenticatedPage,
    next,
  }) => {
    const username = "u".repeat(255);
    const longName = "Bartholomew".repeat(6);
    answerGamePage(
      next,
      mockLoggedGame({
        recording: {
          recordedBy: {
            id: "user-dev",
            username,
            displayName: "Dev",
            profilePicture: null,
          },
        },
        sides: [
          mockSingles(mockUserRef("user-long", longName), { id: "side-long" }),
          mockSingles(mockUserRef("user-bob", "Bob Example"), { id: "side-bob" }),
        ],
      }),
    );
    await authenticatedPage.goto("/en/game/game-logged-1");

    const time = authenticatedPage.locator('time[datetime="2026-11-22"]');
    const hero = authenticatedPage.locator("section", { has: time });
    const played = hero.getByText("Played Sunday, Nov 22, 2026");
    const recordedBy = hero.getByText(`Recorded by @${username}`);
    const matchup = hero.getByText(`${longName} vs Bob Example`, { exact: true });
    await expect(played).toBeVisible();
    await expect(recordedBy).toBeVisible();
    await expect(matchup).toBeVisible();
    await expect(hero.locator("p", { has: time }).getByText("·", { exact: true })).toBeHidden();

    const heroBox = await box(hero);
    const playedBox = await box(played);
    const timeBox = await box(time);
    const recordedByBox = await box(recordedBy);
    expect(Math.abs(timeBox.y - playedBox.y)).toBeLessThan(8);
    expect(recordedByBox.y).toBeGreaterThanOrEqual(playedBox.y + playedBox.height - 1);
    for (const inner of [recordedByBox, await box(matchup)]) {
      expect(inner.x).toBeGreaterThanOrEqual(heroBox.x);
      expect(inner.x + inner.width).toBeLessThanOrEqual(heroBox.x + heroBox.width);
    }
  });
});
