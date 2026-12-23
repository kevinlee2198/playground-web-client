import type { Page } from "@playwright/test";

import { test, expect } from "../fixtures/test-fixtures";
import { answerGamePage } from "../fixtures/game-answers";
import { serveGameEvents } from "../fixtures/game-events";
import { buildConnection } from "../fixtures/mock-data/connection";
import { liveGameOf, mockGame, mockTeam } from "../fixtures/mock-data/games";

const WHOLE_PIXEL_ROUNDING = 1;

function gameWith(homeScore: number) {
  return mockGame({
    gameStatus: "IN_PROGRESS",
    participants: buildConnection([
      mockTeam({
        id: "home",
        name: "Home Team",
        metadata: { __typename: "BasketballParticipantMetadata", score: homeScore },
      }),
      mockTeam({
        id: "away",
        name: "Away Team",
        metadata: { __typename: "BasketballParticipantMetadata", score: 4 },
      }),
    ]),
  });
}

async function homeScores(events: Awaited<ReturnType<typeof serveGameEvents>>, score: number) {
  const subscription = await events.subscription();
  subscription.send({ __typename: "GameScoreUpdatedEvent", game: liveGameOf(gameWith(score)) });
}

async function watchScoreMotion(page: Page) {
  return page.evaluateHandle(() => {
    const seen = { roll: false, pulse: false };
    new MutationObserver(() => {
      seen.roll ||= document.querySelector("[data-roll]") !== null;
      seen.pulse ||= document.querySelector(".animate-score-bg-pulse") !== null;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
    return seen;
  });
}

async function openHomeScore(page: Page) {
  await page.goto("/en/game/game-1");
  const scoreboard = page
    .locator("[aria-live='polite'][aria-atomic='true']")
    .filter({ hasText: "Home Team" });
  const score = scoreboard.getByText("9", { exact: true });
  await expect(score).toBeVisible();
  const handle = await score.elementHandle();
  if (!handle) throw new Error("The home score is not on the page");
  return handle;
}

test.describe("Game score rolling numbers", () => {
  test("a live score change rolls to the new number without the score's width moving", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, gameWith(9));
    const events = await serveGameEvents(page);
    const score = await openHomeScore(page);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const widthBefore = (await score.boundingBox())?.width ?? 0;
    const motion = await watchScoreMotion(page);

    await homeScores(events, 10);
    await page.waitForFunction(() => {
      if (document.querySelector("[data-roll]") === null) return false;
      for (const animation of document.getAnimations()) animation.pause();
      return true;
    });

    const widthDuring = (await score.boundingBox())?.width ?? 0;
    expect(Math.abs(widthDuring - widthBefore)).toBeLessThan(WHOLE_PIXEL_ROUNDING);
    expect(await score.evaluate((element) => element.firstChild?.nodeValue)).toBe("10");
    expect(
      await score.evaluate((element) =>
        Array.from(
          element.querySelectorAll("[data-roll]"),
          (rolling) => rolling.closest("[aria-hidden='true']") !== null,
        ),
      ),
    ).not.toContain(false);

    await page.evaluate(() => {
      for (const animation of document.getAnimations()) animation.play();
    });

    await expect.poll(() => score.evaluate((element) => element.childElementCount)).toBe(0);
    expect(await score.textContent()).toBe("10");
    const widthAfter = (await score.boundingBox())?.width ?? 0;
    expect(Math.abs(widthAfter - widthBefore)).toBeLessThan(WHOLE_PIXEL_ROUNDING);
    expect(await motion.jsonValue()).toMatchObject({ roll: true });
  });

  test("with reduced motion the score changes with no roll and no pulse", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    answerGamePage(next, gameWith(9));
    const events = await serveGameEvents(page);
    const score = await openHomeScore(page);
    const motion = await watchScoreMotion(page);

    await homeScores(events, 10);

    await expect.poll(() => score.textContent()).toBe("10");
    expect(await score.evaluate((element) => element.childElementCount)).toBe(0);
    expect(await motion.jsonValue()).toEqual({ roll: false, pulse: false });
  });
});
