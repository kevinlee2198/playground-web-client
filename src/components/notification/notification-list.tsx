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
import { NotificationItem } from "./notification-item";

interface NotificationListProps {
  notifications: Notification[];
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  hasNextPage: boolean;
  onLoadMore: () => void;
  onMarkAsRead: (id: string) => Promise<void>;
  onRetry: () => void;
}

export function NotificationList({
  notifications,
  isLoading,
  isLoadingMore,
  error,
  hasNextPage,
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

  if (error && notifications.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-8">
        <p className="text-sm text-destructive">{t("error")}</p>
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

      {error && notifications.length > 0 && (
        <div className="flex items-center justify-center gap-2 px-4 py-3">
          <p className="text-xs text-destructive">{t("error")}</p>
          <Button variant="outline" size="sm" onClick={onLoadMore}>
            {tCommon("actions.retry")}
          </Button>
        </div>
      )}

      {hasNextPage && !error && (
        <div className="flex justify-center px-4 py-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onLoadMore}
            disabled={isLoadingMore}
          >
            {isLoadingMore && <Spinner data-icon="inline-start" />}
            {tCommon("actions.loadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
