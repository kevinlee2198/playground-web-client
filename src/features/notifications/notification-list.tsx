"use client";

import { LoadError } from "@/components/playground/load-error";
import { LoadMore } from "@/components/playground/load-more";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { NotificationItem } from "./notification-item";
import type { NotificationEntryFragment } from "./notification-item.generated";

function notificationEntryId(notificationId: string): string {
  return `notification-${notificationId}`;
}

interface NotificationListProps {
  headingId: string;
  notifications: NotificationEntryFragment[];
  newIds: ReadonlySet<string>;
  isLoading: boolean;
  isLoadingMore: boolean;
  failed: "list" | "more" | null;
  hasNextPage: boolean;
  onLoadMore: () => void;
  readAgain: () => void;
  closeBell: () => void;
}

export function NotificationList({
  headingId,
  notifications,
  newIds,
  isLoading,
  isLoadingMore,
  failed,
  hasNextPage,
  onLoadMore,
  readAgain,
  closeBell,
}: NotificationListProps) {
  const t = useTranslations("notifications");

  if (isLoading && !failed && notifications.length === 0) {
    return (
      <div className="divide-y">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2 px-4 py-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
    );
  }

  if (notifications.length === 0) {
    return failed ? (
      <LoadError
        headingId={headingId}
        onRetry={readAgain}
        isLoading={isLoading}
        failure="failed"
      />
    ) : (
      <Empty className="border-0 py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Bell />
          </EmptyMedia>
          <EmptyTitle className="font-display font-semibold">
            {t("empty")}
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="divide-y">
      {notifications.map((notification) => (
        <div key={notification.id} id={notificationEntryId(notification.id)}>
          <NotificationItem
            notification={notification}
            isNew={newIds.has(notification.id)}
            readAgain={readAgain}
            closeBell={closeBell}
          />
        </div>
      ))}

      {failed === "list" ? (
        <LoadError
          headingId={headingId}
          onRetry={readAgain}
          isLoading={isLoading}
          failure="failed"
        />
      ) : hasNextPage ? (
        <LoadMore
          headingId={notificationEntryId(notifications[notifications.length - 1].id)}
          onLoadMore={onLoadMore}
          isLoading={isLoading || isLoadingMore}
          failure={failed === "more" ? "failed" : null}
          className="px-4 py-3"
        />
      ) : null}
    </div>
  );
}
