import type { Page } from "@playwright/test";
import { GameEventsDocument } from "@/features/game-page/game-events.generated";
import type { GameStatsFragment } from "@/features/stats/game-stats.generated";
import { withStats } from "./game-answers";
import { serveLiveEvents } from "./live-events";
import { mockGameStats } from "./mock-data/game-stats";
import { eventGameOf, type MockGame } from "./mock-data/games";

export async function serveGameEvents(page: Page) {
  const live = await serveLiveEvents(page);

  return {
    async subscription(number = 1) {
      const { event, fail } = await live.subscription(GameEventsDocument, number);
      return {
        start: (game: MockGame, stats: Partial<GameStatsFragment>) =>
          event({
            gameEvents: {
              __typename: "GameSubscriptionStartedEvent",
              game: withStats(eventGameOf(game), stats),
            },
          }),
        change: (game: MockGame) =>
          event({ gameEvents: { __typename: "GameChangedEvent", game: eventGameOf(game) } }),
        stats: (stats: Partial<GameStatsFragment>) =>
          event({
            gameEvents: { __typename: "GameStatsChangedEvent", stats: mockGameStats(stats) },
          }),
        fail,
      };
    },
  };
}
