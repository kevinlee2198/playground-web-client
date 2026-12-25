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
import { useNotificationSubscription } from "@/hooks/use-notification-subscription";
import { usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import type { Notification } from "@/lib/types/notification";
import { cn } from "@/lib/utils";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { NotificationList } from "./notification-list";

const PAGE_SIZE = 10;

interface ShownNotifications {
  notifications: Notification[];
  pageInfo: ForwardPageInfo | null;
  loading: "list" | "more" | null;
  failed: "list" | "more" | null;
}

export function NotificationBell() {
  const { data: session } = useSession();
  const t = useTranslations("notifications");
  const pathname = usePathname();

  const [shown, setShown] = useState<ShownNotifications>({
    notifications: [],
    pageInfo: null,
    loading: "list",
    failed: null,
  });
  const { notifications, pageInfo, loading, failed } = shown;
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

  const readList = useCallback(function read() {
    const request = { isOutdated: false };
    newestRequestRef.current = request;

    const first = Math.max(PAGE_SIZE, shownCountRef.current);
    void readNotifications({ first }).then((result) => {
      if (newestRequestRef.current !== request) return;
      if (request.isOutdated) {
        read();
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
  }, []);

  const loadNotifications = useCallback(() => {
    setShown((prev) => ({ ...prev, loading: "list" }));
    readList();
  }, [readList]);

  const changeNotifications = useCallback(
    (change: (notifications: Notification[]) => Notification[]) =>
      setShown((prev) => ({ ...prev, notifications: change(prev.notifications) })),
    [],
  );

  useEffect(() => {
    if (session?.user) readList();
  }, [session?.user, readList]);

  useEffect(() => {
    if (!session?.user) return;

    const POLL_INTERVAL = 5 * 60 * 1000;
    const intervalId = setInterval(() => {
      loadNotifications();
    }, POLL_INTERVAL);

    return () => clearInterval(intervalId);
  }, [session?.user, loadNotifications]);

  const handleIncomingNotification = useCallback(
    (notification: Notification) => {
      newestRequestRef.current.isOutdated = true;
      changeNotifications((prev) => {
        if (prev.some((n) => n.id === notification.id)) {
          return prev;
        }
        return [notification, ...prev];
      });
    },
    [changeNotifications],
  );

  useNotificationSubscription({
    enabled: !!session?.user,
    person: session?.subject ?? null,
    onNotification: handleIncomingNotification,
    onResync: loadNotifications,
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

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  function handleOpenChange(open: boolean) {
    setIsOpen(open);
    if (open) {
      setShown((prev) => ({ ...prev, failed: null }));
      loadNotifications();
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

  const displayCount = unreadCount > 99 ? "99+" : unreadCount.toString();

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span
                className={cn(
                  "absolute -right-1 -top-1 flex items-center justify-center rounded-full bg-live text-live-foreground text-xs font-display font-bold",
                  unreadCount > 9 ? "h-5 min-w-5 px-1" : "h-4 w-4",
                )}
              >
                {displayCount}
              </span>
            )}
            <span className="sr-only">{t("title")}</span>
          </Button>
        }
      />
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h3 id={titleId} className="text-sm font-semibold">
            {t("title")}
          </h3>
          {unreadCount > 0 && (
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
