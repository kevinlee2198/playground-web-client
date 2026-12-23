import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import { GameEventsDocument, type GameEventsSubscription } from "@/hooks/game-events.generated";
import { operationNameOf } from "@/lib/graphql/typed-document";
import { eventPayload } from "./graphql-mock";

type GameEvent = GameEventsSubscription["gameEvents"];

interface ClientMessage {
  id?: string;
  type: string;
  payload?: { operationName?: string };
}

function gameSubscription(socket: WebSocketRoute, id: string | undefined) {
  const send = (type: string, payload: unknown) =>
    socket.send(JSON.stringify({ id, type, payload }));
  return {
    send: (event: GameEvent) =>
      send("next", eventPayload(GameEventsDocument, { gameEvents: event })),
    start() {
      this.send({ __typename: "GameSubscriptionStartedEvent" });
    },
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
