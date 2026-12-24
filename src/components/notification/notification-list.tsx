"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { Notification } from "@/lib/types/notification";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { NotificationItem } from "./notification-item";

interface NotificationListProps {
  notifications: Notification[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasError: boolean;
  hasNextPage: boolean;
  loadMoreRef: RefObject<HTMLButtonElement | null>;
  onLoadMore: () => void;
  onMarkAsRead: (id: string) => Promise<void>;
  onRetry: () => void;
}

export function NotificationList({
  notifications,
  isLoading,
  isLoadingMore,
  hasError,
  hasNextPage,
  loadMoreRef,
  onLoadMore,
  onMarkAsRead,
  onRetry,
}: NotificationListProps) {
  const t = useTranslations("notifications");
  const tCommon = useTranslations("common");

  if (isLoading) {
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

  if (hasError && notifications.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-8">
        <p role="alert" className="text-sm text-destructive">
          {t("error")}
        </p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          {tCommon("actions.retry")}
        </Button>
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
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
        <NotificationItem
          key={notification.id}
          notification={notification}
          onMarkAsRead={onMarkAsRead}
        />
      ))}

      {(hasError || hasNextPage) && (
        <div className="flex items-center justify-center gap-2 px-4 py-3">
          {hasError && (
            <p role="alert" className="text-xs text-destructive">
              {t("error")}
            </p>
          )}
          <Button
            ref={loadMoreRef}
            variant={hasError ? "outline" : "ghost"}
            size="sm"
            onClick={hasError ? onRetry : onLoadMore}
            disabled={isLoadingMore}
            focusableWhenDisabled
          >
            {isLoadingMore && <Spinner data-icon="inline-start" />}
            {tCommon(hasError ? "actions.retry" : "actions.loadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
