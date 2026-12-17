"use client";

import { getAccessToken } from "@/components/auth/actions";
import { notificationInlineFragments } from "@/lib/graphql-fragments";
import {
  disposeGraphQLWsClient,
  getGraphQLWsClient,
} from "@/lib/graphql-ws-client";
import type { Notification, NotificationEvent } from "@/lib/types/notification";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { useEffect, useRef } from "react";

interface UseNotificationSubscriptionOptions {
  enabled: boolean;
  onNotification: (notification: Notification) => void;
  onResync?: () => void;
}

const SUBSCRIPTION_QUERY = jsonToGraphQLQuery({
  subscription: {
    notificationEvents: {
      notification: {
        __typename: true,
        id: true,
        isRead: true,
        createdDate: true,
        __on: notificationInlineFragments,
      },
    },
  },
});

export function useNotificationSubscription({
  enabled,
  onNotification,
  onResync,
}: UseNotificationSubscriptionOptions): void {
  const onNotificationRef = useRef(onNotification);
  const onResyncRef = useRef(onResync);

  useEffect(() => {
    onNotificationRef.current = onNotification;
    onResyncRef.current = onResync;
  });

  useEffect(() => {
    if (!enabled) {
      disposeGraphQLWsClient();
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    let isFirstConnection = true;

    const client = getGraphQLWsClient(getAccessToken);

    const unsubscribeConnected = client.on("connected", () => {
      if (isFirstConnection) {
        isFirstConnection = false;
      } else {
        onResyncRef.current?.();
      }
    });

    const unsubscribe = client.subscribe<{
      notificationEvents: NotificationEvent;
    }>(
      { query: SUBSCRIPTION_QUERY },
      {
        next: (result) => {
          if (result.errors?.length) {
            onResyncRef.current?.();
          } else if (result.data?.notificationEvents?.notification) {
            onNotificationRef.current(
              result.data.notificationEvents.notification,
            );
          }
        },
        error: () => {},
        complete: () => {},
      },
    );

    return () => {
      unsubscribeConnected();
      unsubscribe();
    };
  }, [enabled]);
}
