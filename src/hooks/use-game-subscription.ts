"use client";

import { getAccessToken } from "@/components/auth/actions";
import { subscribe } from "@/lib/graphql/subscribe";
import { getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { CloseCode } from "graphql-ws";
import { useEffect, useRef } from "react";
import {
  GameEventsDocument,
  type GameEventsSubscription,
} from "./game-events.generated";

export type GameEvent = GameEventsSubscription["gameEvents"];

interface UseGameSubscriptionOptions {
  gameId: string;
  enabled: boolean;
  onEvent: (event: GameEvent) => void;
  onConnectionLost?: () => void;
  onReconnect?: () => void;
}

export function useGameSubscription({
  gameId,
  enabled,
  onEvent,
  onConnectionLost,
  onReconnect,
}: UseGameSubscriptionOptions): void {
  const onEventRef = useRef(onEvent);
  const onConnectionLostRef = useRef(onConnectionLost);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onEventRef.current = onEvent;
    onConnectionLostRef.current = onConnectionLost;
    onReconnectRef.current = onReconnect;
  });

  useEffect(() => {
    if (!enabled) return;

    let isFirstConnection = true;
    let hasEverConnected = false;
    let latestEvent: GameEvent | null = null;
    let throttleTimer: ReturnType<typeof setTimeout> | null = null;
    let isPaused = false;

    function flushEvent() {
      if (latestEvent) {
        onEventRef.current(latestEvent);
        latestEvent = null;
      }
    }

    function scheduleFlush() {
      if (throttleTimer) clearTimeout(throttleTimer);
      throttleTimer = setTimeout(() => {
        throttleTimer = null;
        if (!isPaused) flushEvent();
      }, 300);
    }

    function handleVisibilityChange() {
      isPaused = document.hidden;
      if (!isPaused) flushEvent();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const client = getGraphQLWsClient(getAccessToken);

    const unsubscribeConnected = client.on("connected", () => {
      if (!isFirstConnection) {
        onReconnectRef.current?.();
      }
      isFirstConnection = false;
      hasEverConnected = true;
    });

    let disposed = false;

    const unsubscribeClosed = client.on("closed", (event) => {
      // event is CloseEvent (browser) or TerminatedCloseEvent (graphql-ws terminate()).
      // If code is undefined (e.g., raw Error), treat as connection lost.
      const code = (event as { code?: number })?.code;
      if (!disposed && hasEverConnected && code !== CloseCode.Forbidden) {
        onConnectionLostRef.current?.();
      }
    });

    const unsubscribe = subscribe(
      client,
      GameEventsDocument,
      { gameId },
      {
        next: (result) => {
          const event = result.data?.gameEvents;
          if (!event || !event.__typename) {
            console.warn(
              "[useGameSubscription] Malformed event received:",
              result,
            );
            return;
          }
          latestEvent = event;
          if (!isPaused) scheduleFlush();
        },
        error: (error) => {
          if (Array.isArray(error)) {
            for (const err of error) {
              console.error(
                "[useGameSubscription] GraphQL error:",
                err.message,
                err,
              );
            }
          } else {
            console.error("[useGameSubscription] Subscription error:", error);
          }
        },
        complete: () => {},
      },
    );

    return () => {
      disposed = true;
      unsubscribeConnected();
      unsubscribeClosed();
      unsubscribe();
      if (throttleTimer) clearTimeout(throttleTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, gameId]);
}
