"use client";

import type { NotificationEntryFragment } from "@/components/notification/notification-item.generated";
import { stayLive } from "@/lib/graphql/stay-live";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { useEffect, useEffectEvent } from "react";
import {
  NotificationEventsDocument,
  type NotificationEventsSubscription,
} from "./notification-events.generated";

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
    if (!enabled) {
      disposeGraphQLWsClient();
      return;
    }

    return stayLive(getGraphQLWsClient(person), NotificationEventsDocument, {
      next: ({ notificationEvents }) => receive(notificationEvents),
      onStart: () => started(),
    });
  }, [enabled, person]);
}
