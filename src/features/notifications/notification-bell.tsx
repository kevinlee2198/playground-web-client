"use client";

import { useHasNoAccount } from "@/components/auth/current-user";
import { PageSubjectProvider } from "@/components/auth/page-person";
import { isArrivalExpected } from "@/components/playground/arrival";
import { NewCount, newCountText } from "@/components/playground/new-count";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNotificationEvents } from "@/features/notifications/use-notification-events";
import { usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { NotificationList } from "./notification-list";
import { useNotificationList } from "./use-notification-list";

export function NotificationBell() {
  const { data: session } = useSession();
  const hasNoAccount = useHasNoAccount();
  const hasBell = !!session?.user && !hasNoAccount;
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
    enabled: hasBell,
    person: owner,
    onStart: () => {
      if (isOpen) list.readAgain();
    },
    onUnreadCount: setUnreadCount,
    onArrived: list.add,
  });

  if (!hasBell) return null;

  const showsNewCount = unreadCount > 0 && !isOpen;

  return (
    <Popover open={isOpen} onOpenChange={(open) => (open ? list.open() : list.close())}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="h-5 w-5" />
            {showsNewCount && <NewCount count={unreadCount} className="-right-1 -top-1" />}
            <span className="sr-only">
              {showsNewCount ? t("titleWithNew", { number: newCountText(unreadCount) }) : t("title")}
            </span>
          </Button>
        }
      />
      <PopoverContent
        align="end"
        className="w-[360px] p-0"
        finalFocus={isArrivalExpected() ? false : undefined}
      >
        <div className="border-b px-4 py-3">
          <h3 id={titleId} className="text-sm font-semibold">
            {t("title")}
          </h3>
        </div>
        <ScrollArea className="max-h-[400px] overscroll-contain">
          <PageSubjectProvider value={owner}>
            <NotificationList
              headingId={titleId}
              notifications={list.entries}
              newIds={list.newIds}
              isLoading={list.loading === "list"}
              isLoadingMore={list.loading === "more"}
              failed={list.failed}
              hasNextPage={list.hasNextPage}
              onLoadMore={list.loadMore}
              readAgain={list.readAgain}
              closeBell={list.close}
            />
          </PageSubjectProvider>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
