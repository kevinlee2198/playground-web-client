"use client";

import {
  loadFollowers,
  loadFollowing,
  removeFollower,
} from "@/app/[locale]/user/[username]/actions";
import { getInitials } from "@/components/ui/user-avatar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { useAnnouncement } from "@/hooks/use-announcement";
import { Link } from "@/i18n/navigation";
import type {
  FollowListItem,
  FollowListResult,
  FollowStateChange,
} from "@/lib/types/follow";
import { Lock, MoreVertical, UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "@/components/ui/toast";
import { FollowButton } from "./follow-button";
import { FollowsYouBadge } from "./follows-you-badge";

interface FollowListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  type: "followers" | "following";
  isOwnProfile: boolean;
}

export function FollowListDialog({
  open,
  onOpenChange,
  userId,
  type,
  isOwnProfile,
}: FollowListDialogProps) {
  const t = useTranslations("profile.follow");
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1}>
            {type === "followers" ? t("followers") : t("followingLabel")}
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh]">
          <FollowList
            key={`${userId}:${type}`}
            userId={userId}
            type={type}
            isOwnProfile={isOwnProfile}
            titleRef={titleRef}
            onClose={() => onOpenChange(false)}
          />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

interface FollowListProps {
  userId: number;
  type: "followers" | "following";
  isOwnProfile: boolean;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
}

function FollowList({
  userId,
  type,
  isOwnProfile,
  titleRef,
  onClose,
}: FollowListProps) {
  const t = useTranslations("profile.follow");
  const tPrivate = useTranslations("profile.privateProfile");
  const tErrors = useTranslations("profile.errors");
  const [list, setList] = useState<FollowListResult | { status: "loading" }>({
    status: "loading",
  });
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  const [announcement, announce] = useAnnouncement();
  const [isPending, startTransition] = useTransition();
  const contentRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const isLoadingMoreRef = useRef(false);

  const load = useCallback(
    async (after?: string): Promise<FollowListResult> => {
      const loader = type === "followers" ? loadFollowers : loadFollowing;
      try {
        return await loader(userId, after);
      } catch {
        return { status: "error" };
      }
    },
    [type, userId],
  );

  useEffect(() => {
    void load().then(setList);
  }, [load]);

  const loadMore = useCallback(
    (after: string) => {
      if (isLoadingMoreRef.current) return;
      isLoadingMoreRef.current = true;
      void load(after).then((result) => {
        isLoadingMoreRef.current = false;
        if (result.status === "error") {
          setLoadMoreFailed(true);
          return;
        }
        if (
          result.status !== "loaded" &&
          contentRef.current?.contains(document.activeElement)
        ) {
          titleRef.current?.focus();
        }
        setList((prev) =>
          result.status === "loaded" && prev.status === "loaded"
            ? { ...result, items: [...prev.items, ...result.items] }
            : result,
        );
      });
    },
    [load, titleRef],
  );

  const items = list.status === "loaded" ? list.items : [];
  const nextCursor = list.status === "loaded" ? list.nextCursor : null;

  useEffect(() => {
    if (nextCursor === null) return;

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore(nextCursor);
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [nextCursor, loadMore]);

  function updateItems(update: (items: FollowListItem[]) => FollowListItem[]) {
    setList((prev) =>
      prev.status === "loaded" ? { ...prev, items: update(prev.items) } : prev,
    );
  }

  function handleRetry() {
    titleRef.current?.focus();
    setList({ status: "loading" });
    void load().then(setList);
  }

  function handleRetryMore(after: string) {
    const controls = listRef.current?.querySelectorAll<HTMLElement>("a, button");
    (controls?.[controls.length - 1] ?? titleRef.current)?.focus();
    setLoadMoreFailed(false);
    loadMore(after);
  }

  function removeRow(rowUserId: number) {
    const rows = Array.from(listRef.current?.children ?? []);
    const index = rows.findIndex(
      (row) => row.getAttribute("data-user-id") === String(rowUserId),
    );
    const controls = (rows[index + 1] ?? rows[index - 1])?.querySelectorAll<HTMLElement>(
      "button",
    );
    (controls?.[controls.length - 1] ?? titleRef.current)?.focus();
    updateItems((items) => items.filter((item) => item.user.id !== rowUserId));
  }

  function handleRemoveFollower(targetUserId: number) {
    startTransition(async () => {
      const result = await removeFollower(targetUserId);
      if (result.success) {
        removeRow(targetUserId);
        toast.add({ title: t("removeFollowerSuccess"), type: "success" });
      } else {
        toast.add({ title: t("removeFollowerError"), type: "error" });
      }
    });
  }

  function handleFollowChange(
    changed: FollowListItem,
    index: number,
    change: FollowStateChange,
  ) {
    const isOwnFollowing = isOwnProfile && type === "following";
    if (isOwnFollowing && change.type === "unfollowed") {
      removeRow(changed.user.id);
      return;
    }

    if (change.type !== "followed" && change.type !== "unfollowed") return;

    const nowFollowing = change.type === "followed";
    const withFollow = (item: FollowListItem): FollowListItem => ({
      ...item,
      user: {
        ...item.user,
        viewerFollowsUser: nowFollowing,
        ...(nowFollowing ? { viewerSentFollowRequest: null } : {}),
      },
    });
    updateItems((items) => {
      if (items.some((item) => item.id === changed.id)) {
        return items.map((item) => (item.id === changed.id ? withFollow(item) : item));
      }
      return isOwnFollowing && nowFollowing
        ? [...items.slice(0, index), withFollow(changed), ...items.slice(index)]
        : items;
    });
  }

  const emptyMessage =
    type === "followers" ? t("noFollowersYet") : t("notFollowingAnyone");

  return (
    <div ref={contentRef}>
      <div aria-live="polite">
        {list.status === "loading" ? (
          <TypographyMuted className="sr-only">{t("loading")}</TypographyMuted>
        ) : null}

        <TypographyMuted className="sr-only">{announcement}</TypographyMuted>

        {list.status === "private" ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Lock className="mb-2 size-8 text-muted-foreground" aria-hidden="true" />
            <TypographyP className="font-medium">{tPrivate("title")}</TypographyP>
            <TypographyMuted className="max-w-xs text-pretty">
              {tPrivate("description")}
            </TypographyMuted>
          </div>
        ) : null}

        {list.status === "unavailable" ? (
          <div className="flex items-center justify-center py-8">
            <TypographyMuted>{tErrors("notFound")}</TypographyMuted>
          </div>
        ) : null}

        {list.status === "error" ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8">
            <TypographyMuted>{t("loadError")}</TypographyMuted>
            <Button variant="outline" size="sm" onClick={handleRetry}>
              {t("retry")}
            </Button>
          </div>
        ) : null}

        {list.status === "loaded" && items.length === 0 && nextCursor === null ? (
          <div className="flex items-center justify-center py-8">
            <TypographyMuted>{emptyMessage}</TypographyMuted>
          </div>
        ) : null}
      </div>

      {list.status === "loading" ? (
        <div className="flex flex-col gap-3 p-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-9 w-24" />
            </div>
          ))}
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul ref={listRef} className="flex flex-col gap-1">
          {items.map((item, index) => (
            <li
              key={item.id}
              data-user-id={item.user.id}
              className="flex min-h-[44px] items-center gap-3 rounded-md px-2 py-2"
            >
              <Link
                href={`/user/${item.user.username}`}
                className="shrink-0"
                onClick={onClose}
              >
                <Avatar>
                  {item.user.profilePicture?.thumbnailUrl ? (
                    <AvatarImage
                      src={item.user.profilePicture.thumbnailUrl}
                      alt={item.user.displayName}
                    />
                  ) : null}
                  <AvatarFallback>
                    {getInitials(item.user.displayName)}
                  </AvatarFallback>
                </Avatar>
              </Link>

              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Link
                  href={`/user/${item.user.username}`}
                  className="truncate font-medium text-sm hover:underline"
                  onClick={onClose}
                >
                  {item.user.displayName}
                </Link>
                {item.user.userFollowsViewer &&
                !item.user.viewerFollowsUser ? (
                  <FollowsYouBadge className="shrink-0" />
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <FollowButton
                  userId={item.user.id}
                  displayName={item.user.displayName}
                  initialViewerFollowsUser={item.user.viewerFollowsUser ?? false}
                  initialViewerSentFollowRequest={item.user.viewerSentFollowRequest}
                  onFollowChange={(change) =>
                    handleFollowChange(item, index, change)
                  }
                  onAnnounce={announce}
                />

                {isOwnProfile && type === "followers" ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t("moreOptionsFor", {
                            name: item.user.displayName,
                          })}
                        />
                      }
                    >
                      <MoreVertical className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem
                        onClick={() =>
                          handleRemoveFollower(item.user.id)
                        }
                        disabled={isPending}
                      >
                        <UserMinus className="mr-2 h-4 w-4" />
                        {t("removeFollower")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {nextCursor !== null ? (
        <div aria-live="polite">
          {loadMoreFailed ? (
            <div className="flex flex-col items-center gap-2 py-4">
              <TypographyMuted>{t("loadMoreError")}</TypographyMuted>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleRetryMore(nextCursor)}
              >
                {t("retry")}
              </Button>
            </div>
          ) : (
            <div ref={sentinelRef} className="flex justify-center py-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
