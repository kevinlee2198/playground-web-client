import type { Page } from "@playwright/test";
import type { NotificationEntryFragment } from "@/features/notifications/notification-item.generated";
import { NotificationEventsDocument } from "@/features/notifications/notification-events.generated";
import { serveLiveEvents } from "./live-events";

export async function serveNotificationEvents(page: Page) {
  const live = await serveLiveEvents(page);

  return {
    async subscription(number = 1) {
      const { event, fail } = await live.subscription(NotificationEventsDocument, number);
      return {
        unread: (unreadCount: number, notification: NotificationEntryFragment | null = null) =>
          event({ notificationEvents: { unreadCount, notification } }),
        fail,
      };
    },
  };
}
