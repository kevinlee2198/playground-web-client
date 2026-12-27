"use client";

import { usePageSubject } from "@/components/auth/page-person";
import { MAX_RETRIES, retryWait, STABLE_AFTER_MS } from "@/lib/graphql/live-timing";
import { subscribe } from "@/lib/graphql/subscribe";
import { getGraphQLWsClient, isConnected } from "@/lib/graphql/ws-client";
import { useEffect, useRef } from "react";
import { ChatEventsDocument, type ChatEventsSubscription } from "./chat-events.generated";

export type ChatEvent = ChatEventsSubscription["chatEvents"];
export type ChatRoomEvent = Extract<ChatEvent, { chatRoomId: string }>;

interface UseChatSubscriptionOptions {
  enabled: boolean;
  onEvent: (event: ChatEvent) => void;
  onReconnect?: () => void;
}

export function useChatSubscription({
  enabled,
  onEvent,
  onReconnect,
}: UseChatSubscriptionOptions): void {
  const person = usePageSubject();
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onEventRef.current = onEvent;
    onReconnectRef.current = onReconnect;
  });

  useEffect(() => {
    if (!enabled) return;

    const client = getGraphQLWsClient(person);
    let isFirstConnection = !isConnected(client);
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: () => void;

    const unsubscribeConnected = client.on("connected", () => {
      if (!isFirstConnection) {
        onReconnectRef.current?.();
      }
      isFirstConnection = false;
    });

    function start() {
      const startedAt = Date.now();
      unsubscribe = subscribe(client, ChatEventsDocument, {}, {
        next: ({ data, errors }) => {
          if (errors?.length) {
            console.error("[useChatSubscription] Event with errors:", errors);
            onReconnectRef.current?.();
          } else if (data) {
            onEventRef.current(data.chatEvents);
          }
        },
        error: (error) => {
          console.error("[useChatSubscription] Subscription error:", error);
          if (Date.now() - startedAt >= STABLE_AFTER_MS) retries = 0;
          if (retries === MAX_RETRIES) return;
          retryTimer = setTimeout(startAgain, retryWait(retries));
          retries += 1;
        },
        complete: () => {},
      });
    }

    function startAgain() {
      unsubscribe();
      start();
      if (isConnected(client)) onReconnectRef.current?.();
    }

    start();
    return () => {
      clearTimeout(retryTimer);
      unsubscribeConnected();
      unsubscribe();
    };
  }, [enabled, person]);
}
