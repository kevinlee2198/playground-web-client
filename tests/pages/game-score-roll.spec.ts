import type { Page } from "@playwright/test";

import { test, expect } from "../fixtures/test-fixtures";
import {
  GameEventsDocument,
  type GameEventsSubscription,
} from "@/hooks/game-events.generated";
import { operationNameOf } from "@/lib/graphql/typed-document";
import { answerGamePage } from "../fixtures/game-answers";
import { eventPayload } from "../fixtures/graphql-mock";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockGame, mockTeam } from "../fixtures/mock-data/games";

const WHOLE_PIXEL_ROUNDING = 1;

function liveGame(homeScore: number) {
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

async function serveGameEvents(page: Page) {
  const subscribed = Promise.withResolvers<(event: GameEventsSubscription["gameEvents"]) => void>();
  await page.routeWebSocket(/\/graphql$/, (socket) => {
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as {
        id?: string;
        type: string;
        payload?: { operationName?: string };
      };
      if (message.type === "connection_init") {
        socket.send(JSON.stringify({ type: "connection_ack" }));
      } else if (
        message.type === "subscribe" &&
        message.payload?.operationName === operationNameOf(GameEventsDocument)
      ) {
        subscribed.resolve((event) =>
          socket.send(
            JSON.stringify({
              id: message.id,
              type: "next",
              payload: eventPayload(GameEventsDocument, { gameEvents: event }),
            }),
          ),
        );
      }
    });
  });
  return {
    async homeScored(score: number) {
      const sendEvent = await subscribed.promise;
      sendEvent({
        __typename: "GameScoreUpdatedEvent",
        game: liveGame(score),
      });
    },
  };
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
    answerGamePage(next, liveGame(9));
    const events = await serveGameEvents(page);
    const score = await openHomeScore(page);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const widthBefore = (await score.boundingBox())?.width ?? 0;
    const motion = await watchScoreMotion(page);

    await events.homeScored(10);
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
    answerGamePage(next, liveGame(9));
    const events = await serveGameEvents(page);
    const score = await openHomeScore(page);
    const motion = await watchScoreMotion(page);

    await events.homeScored(10);

    await expect.poll(() => score.textContent()).toBe("10");
    expect(await score.evaluate((element) => element.childElementCount)).toBe(0);
    expect(await motion.jsonValue()).toEqual({ roll: false, pulse: false });
  });
});
