import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import { GameEventsDocument, type GameEventsSubscription } from "@/hooks/game-events.generated";
import { operationNameOf } from "@/lib/graphql/typed-document";
import type { GameStatsFragment } from "@/lib/stats/game-stats.generated";
import { type MockStats, withStats } from "./game-answers";
import { eventPayload } from "./graphql-mock";
import { mockGameStats } from "./mock-data/game-stats";
import { eventGameOf, type MockGame } from "./mock-data/games";

type GameEvent = GameEventsSubscription["gameEvents"];

interface ClientMessage {
  id?: string;
  type: string;
  payload?: { operationName?: string };
}

function gameSubscription(socket: WebSocketRoute, id: string | undefined) {
  const send = (type: string, payload: unknown) =>
    socket.send(JSON.stringify({ id, type, payload }));
  const sendEvent = (event: GameEvent) =>
    send("next", eventPayload(GameEventsDocument, { gameEvents: event }));
  return {
    start: (game: MockGame, stats: MockStats = {}) =>
      sendEvent({
        __typename: "GameSubscriptionStartedEvent",
        game: withStats(eventGameOf(game), stats),
      }),
    change: (game: MockGame) =>
      sendEvent({ __typename: "GameChangedEvent", game: eventGameOf(game) }),
    stats: (stats: Partial<GameStatsFragment>) =>
      sendEvent({ __typename: "GameStatsChangedEvent", stats: mockGameStats(stats) }),
    fail: (classification: string) =>
      send("error", [{ message: classification, extensions: { classification } }]),
  };
}

export async function serveGameEvents(page: Page) {
  const subscriptions: ReturnType<typeof gameSubscription>[] = [];
  await page.routeWebSocket(/\/graphql$/, (socket) => {
    socket.onMessage((raw) => {
      const { id, type, payload } = JSON.parse(String(raw)) as ClientMessage;
      if (type === "connection_init") {
        socket.send(JSON.stringify({ type: "connection_ack" }));
      } else if (
        type === "subscribe" &&
        payload?.operationName === operationNameOf(GameEventsDocument)
      ) {
        subscriptions.push(gameSubscription(socket, id));
      }
    });
  });

  return {
    async subscription(number = 1) {
      await expect.poll(() => subscriptions.length).toBe(number);
      return subscriptions[number - 1];
    },
  };
}
