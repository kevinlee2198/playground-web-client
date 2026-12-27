"use client";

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
import { cn } from "@/lib/utils";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { NotificationList } from "./notification-list";
import { useNotificationList } from "./use-notification-list";

export function NotificationBell() {
  const { data: session } = useSession();
  const t = useTranslations("notifications");
  const pathname = usePathname();

  const [unreadCount, setUnreadCount] = useState(0);
  const owner = session?.subject ?? null;
  const list = useNotificationList(owner, unreadCount);
  const { isOpen } = list;

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (isOpen) list.close();
  }

  const titleId = useId();

  useNotificationEvents({
    enabled: !!session?.user,
    person: owner,
    onStart: () => {
      if (isOpen) list.readAgain();
    },
    onUnreadCount: setUnreadCount,
    onArrived: list.add,
  });

  if (!session?.user) return null;

  const newCount = unreadCount > 9 ? "9+" : unreadCount.toString();
  const showsNewCount = unreadCount > 0 && !isOpen;

  return (
    <Popover open={isOpen} onOpenChange={(open) => (open ? list.open() : list.close())}>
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
        <div className="border-b px-4 py-3">
          <h3 id={titleId} className="text-sm font-semibold">
            {t("title")}
          </h3>
        </div>
        <ScrollArea className="max-h-[400px] overscroll-contain">
          <NotificationList
            headingId={titleId}
            notifications={list.entries}
            newIds={list.newIds}
            isLoading={list.loading === "list"}
            isLoadingMore={list.loading === "more"}
            failed={list.failed}
            hasNextPage={list.hasNextPage}
            onLoadMore={list.loadMore}
            onRetry={list.readAgain}
          />
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
