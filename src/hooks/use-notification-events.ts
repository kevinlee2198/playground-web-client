"use client";

import type { NotificationEntryFragment } from "@/components/notification/notification-item.generated";
import { subscribeLive } from "@/lib/graphql/subscribe-live";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { useEffect, useEffectEvent } from "react";
import {
  NotificationEventsDocument,
  type NotificationEventsSubscription,
} from "./notification-events.generated";

const RESTART_AFTER_MS = 60_000;

interface UseNotificationEventsOptions {
  enabled: boolean;
  person: string | null;
  onStart: () => void;
  onUnreadCount: (unreadCount: number) => void;
  onArrived: (notification: NotificationEntryFragment) => void;
}

export function useNotificationEvents({
  enabled,
  person,
  onStart,
  onUnreadCount,
  onArrived,
}: UseNotificationEventsOptions): void {
  const started = useEffectEvent(onStart);
  const receive = useEffectEvent(
    ({ unreadCount, notification }: NotificationEventsSubscription["notificationEvents"]) => {
      onUnreadCount(unreadCount);
      if (notification) onArrived(notification);
    },
  );

  useEffect(() => {
    if (!enabled) disposeGraphQLWsClient();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    const client = getGraphQLWsClient(person);
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: () => void;

    function subscribe() {
      unsubscribe = subscribeLive(
        client,
        NotificationEventsDocument,
        {},
        {
          next: ({ data }) => {
            if (data) receive(data.notificationEvents);
          },
          onState: (state) => {
            if (state.status === "live") started();
            if (state.status === "stopped" && state.reason !== "signIn") {
              restartTimer = setTimeout(subscribe, RESTART_AFTER_MS);
            }
          },
        },
      );
    }

    subscribe();
    return () => {
      clearTimeout(restartTimer);
      unsubscribe();
    };
  }, [enabled, person]);
}
