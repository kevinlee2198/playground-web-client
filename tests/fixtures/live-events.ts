import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import { operationNameOf, type TypedDocument } from "@/lib/graphql/typed-document";
import { eventPayload } from "./graphql-mock";

interface ClientMessage {
  id?: string;
  type: string;
  payload?: { operationName?: string };
}

interface Subscription {
  operationName: string | undefined;
  send: (type: string, payload: unknown) => void;
}

function subscriptionOn(socket: WebSocketRoute, { id, payload }: ClientMessage): Subscription {
  return {
    operationName: payload?.operationName,
    send: (type, payload) => socket.send(JSON.stringify({ id, type, payload })),
  };
}

export async function serveLiveEvents(page: Page) {
  const subscriptions: Subscription[] = [];
  await page.routeWebSocket(/\/graphql$/, (socket) => {
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as ClientMessage;
      if (message.type === "connection_init") {
        socket.send(JSON.stringify({ type: "connection_ack" }));
      } else if (message.type === "subscribe") {
        subscriptions.push(subscriptionOn(socket, message));
      }
    });
  });

  return {
    async subscription<TResult, TVariables>(
      document: TypedDocument<TResult, TVariables>,
      number = 1,
    ) {
      const operationName = operationNameOf(document);
      const ofDocument = () =>
        subscriptions.filter((subscription) => subscription.operationName === operationName);
      await expect.poll(() => ofDocument().length).toBe(number);
      const subscription = ofDocument()[number - 1];
      return {
        event: (data: NoInfer<TResult>) =>
          subscription.send("next", eventPayload(document, data)),
        fail: (classification: string) =>
          subscription.send("error", [
            { message: classification, extensions: { classification } },
          ]),
      };
    },
  };
}
