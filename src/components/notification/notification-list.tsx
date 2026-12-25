"use client";

import { LoadError } from "@/components/playground/load-error";
import { LoadMoreError } from "@/components/playground/load-more-error";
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
  headingId: string;
  notifications: Notification[];
  isLoading: boolean;
  isLoadingMore: boolean;
  failed: "list" | "more" | null;
  hasNextPage: boolean;
  loadMoreRef: RefObject<HTMLButtonElement | null>;
  onLoadMore: () => void;
  onMarkAsRead: (id: string) => Promise<void>;
  onRetry: () => void;
}

export function NotificationList({
  headingId,
  notifications,
  isLoading,
  isLoadingMore,
  failed,
  hasNextPage,
  loadMoreRef,
  onLoadMore,
  onMarkAsRead,
  onRetry,
}: NotificationListProps) {
  const t = useTranslations("notifications");
  const tCommon = useTranslations("common");

  if (isLoading && !failed) {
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
        onRetry={onRetry}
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

  const FailedBelowEntries = failed === "more" ? LoadMoreError : LoadError;

  return (
    <div className="divide-y">
      {notifications.map((notification) => (
        <NotificationItem
          key={notification.id}
          notification={notification}
          onMarkAsRead={onMarkAsRead}
        />
      ))}

      {failed ? (
        <FailedBelowEntries
          headingId={headingId}
          onRetry={onRetry}
          isLoading={isLoading || isLoadingMore}
          failure="failed"
        />
      ) : hasNextPage ? (
        <div className="flex justify-center px-4 py-3">
          <Button
            ref={loadMoreRef}
            variant="ghost"
            size="sm"
            onClick={onLoadMore}
            disabled={isLoadingMore}
            focusableWhenDisabled
          >
            {isLoadingMore && <Spinner data-icon="inline-start" />}
            {tCommon("actions.loadMore")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
