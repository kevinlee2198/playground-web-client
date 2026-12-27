"use client";

import { readNotifications } from "@/app/api/read/notifications/read-notifications";
import { markNotificationsAsRead } from "@/components/notification/actions";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNotificationEvents } from "@/hooks/use-notification-events";
import { usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import { cn } from "@/lib/utils";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { NotificationEntryFragment } from "./notification-item.generated";
import { NotificationList } from "./notification-list";

const PAGE_SIZE = 10;

interface ShownNotifications {
  notifications: NotificationEntryFragment[];
  pageInfo: ForwardPageInfo | null;
  loading: "list" | "more" | null;
  failed: "list" | "more" | null;
}

const LOADING_LIST: ShownNotifications = {
  notifications: [],
  pageInfo: null,
  loading: "list",
  failed: null,
};

export function NotificationBell() {
  const { data: session } = useSession();
  const t = useTranslations("notifications");
  const pathname = usePathname();

  const [shown, setShown] = useState(LOADING_LIST);
  const { notifications, pageInfo, loading, failed } = shown;
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (isOpen) {
      setIsOpen(false);
    }
  }

  const newestRequestRef = useRef({ isOutdated: false });
  const shownCountRef = useRef(0);
  const titleId = useId();
  const markingInFlightRef = useRef(new Set<string>());

  useEffect(() => {
    shownCountRef.current = notifications.length;
  }, [notifications.length]);

  function readList() {
    const request = { isOutdated: false };
    newestRequestRef.current = request;

    const first = Math.max(PAGE_SIZE, shownCountRef.current);
    void readNotifications({ first }).then((result) => {
      if (newestRequestRef.current !== request) return;
      if (request.isOutdated) {
        readList();
        return;
      }
      if (result.kind !== "loaded") {
        setShown((prev) => ({ ...prev, loading: null, failed: prev.failed ?? "list" }));
        return;
      }
      const { edges, pageInfo } = result.data;
      setShown({
        notifications: edges.map(({ node }) =>
          markingInFlightRef.current.has(node.id) ? { ...node, isRead: true } : node,
        ),
        pageInfo,
        loading: null,
        failed: null,
      });
    });
  }

  function loadNotifications() {
    setShown((prev) => ({ ...prev, loading: "list" }));
    readList();
  }

  const changeNotifications = useCallback(
    (change: (notifications: NotificationEntryFragment[]) => NotificationEntryFragment[]) =>
      setShown((prev) => ({ ...prev, notifications: change(prev.notifications) })),
    [],
  );

  useNotificationEvents({
    enabled: !!session?.user,
    person: session?.subject ?? null,
    onStart: () => {
      if (isOpen) loadNotifications();
    },
    onUnreadCount: setUnreadCount,
    onArrived: (notification) => {
      newestRequestRef.current.isOutdated = true;
      changeNotifications((prev) =>
        prev.some((n) => n.id === notification.id) ? prev : [notification, ...prev],
      );
    },
  });

  const handleMarkAsRead = useCallback(async (id: string): Promise<void> => {
    if (markingInFlightRef.current.has(id)) return;
    markingInFlightRef.current.add(id);

    changeNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );

    const result = await markNotificationsAsRead([id]).catch(() => null);
    markingInFlightRef.current.delete(id);

    if (result?.success) {
      newestRequestRef.current.isOutdated = true;
    } else if (!markingInFlightRef.current.has(id)) {
      changeNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: false } : n)),
      );
    }
  }, [changeNotifications]);

  const handleMarkAllAsRead = useCallback(async (): Promise<void> => {
    const unreadIds = notifications
      .filter((n) => !n.isRead)
      .map((n) => n.id)
      .filter((id) => !markingInFlightRef.current.has(id));

    if (unreadIds.length === 0) return;

    for (const id of unreadIds) markingInFlightRef.current.add(id);

    changeNotifications((prev) =>
      prev.map((n) => (unreadIds.includes(n.id) ? { ...n, isRead: true } : n)),
    );

    const result = await markNotificationsAsRead(unreadIds).catch(() => null);
    for (const id of unreadIds) markingInFlightRef.current.delete(id);

    if (result?.success) {
      newestRequestRef.current.isOutdated = true;
    } else {
      changeNotifications((prev) =>
        prev.map((n) =>
          unreadIds.includes(n.id) && !markingInFlightRef.current.has(n.id)
            ? { ...n, isRead: false }
            : n,
        ),
      );
    }
  }, [notifications, changeNotifications]);

  if (!session?.user) return null;

  function handleOpenChange(open: boolean) {
    setIsOpen(open);
    if (open) {
      shownCountRef.current = 0;
      setShown(LOADING_LIST);
      readList();
    }
  }

  async function handleLoadMore() {
    const after = pageInfo?.endCursor;
    if (!after) return;
    const request = { isOutdated: false };
    newestRequestRef.current = request;
    setShown((prev) => ({ ...prev, loading: "more" }));

    const result = await readNotifications({ first: PAGE_SIZE, after });
    if (newestRequestRef.current !== request) return;
    const next = result.kind === "loaded" ? result.data : null;
    if (!next) {
      setShown((prev) => ({ ...prev, loading: null, failed: "more" }));
      return;
    }
    setShown((prev) => ({
      notifications: [...prev.notifications, ...next.edges.map(({ node }) => node)],
      pageInfo: next.pageInfo,
      loading: null,
      failed: null,
    }));
  }

  const newCount = unreadCount > 9 ? "9+" : unreadCount.toString();
  const showsNewCount = unreadCount > 0 && !isOpen;

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="h-5 w-5" />
            {showsNewCount && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -right-1 -top-1 flex items-center justify-center rounded-full bg-live text-live-foreground text-xs font-display font-bold",
                  unreadCount > 9 ? "h-5 min-w-5 px-1" : "h-4 w-4",
                )}
              >
                {newCount}
              </span>
            )}
            <span className="sr-only">
              {showsNewCount ? t("titleWithNew", { number: newCount }) : t("title")}
            </span>
          </Button>
        }
      />
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 id={titleId} className="text-sm font-semibold">
            {t("title")}
          </h3>
          {notifications.some((n) => !n.isRead) && (
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              className="rounded text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {t("markAllRead")}
            </button>
          )}
        </div>
        <ScrollArea className="max-h-[400px] overscroll-contain">
          <NotificationList
            headingId={titleId}
            notifications={notifications}
            isLoading={loading === "list"}
            isLoadingMore={loading === "more"}
            failed={failed}
            hasNextPage={pageInfo?.hasNextPage ?? false}
            onLoadMore={handleLoadMore}
            onMarkAsRead={handleMarkAsRead}
            onRetry={loadNotifications}
          />
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
