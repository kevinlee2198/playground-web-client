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
import { Link } from "@/i18n/navigation";
import type {
  FollowListItem,
  FollowListResult,
  FollowStateChange,
} from "@/lib/types/follow";
import { Lock, MoreVertical, UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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

type FollowListState = FollowListResult | { status: "loading" };

const PAGE_SIZE = 20;

export function FollowListDialog({
  open,
  onOpenChange,
  userId,
  type,
  isOwnProfile,
}: FollowListDialogProps) {
  const t = useTranslations("profile.follow");
  const tPrivate = useTranslations("profile.privateProfile");
  const [answer, setAnswer] = useState<{
    key: string;
    result: FollowListResult;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);
  const isLoadingMoreRef = useRef(false);

  const listKey = `${userId}:${type}`;
  const list: FollowListState =
    answer !== null && answer.key === listKey
      ? answer.result
      : { status: "loading" };

  const load = useCallback(
    async (after?: string): Promise<FollowListResult> => {
      const loader = type === "followers" ? loadFollowers : loadFollowing;
      try {
        return await loader(userId, PAGE_SIZE, after);
      } catch {
        return { status: "error" };
      }
    },
    [type, userId],
  );

  const loadFirstPage = useCallback(() => {
    const request = ++requestRef.current;
    isLoadingMoreRef.current = false;
    void load().then((result) => {
      if (request === requestRef.current) setAnswer({ key: listKey, result });
    });
  }, [listKey, load]);

  const loadMore = useCallback(
    (after: string) => {
      if (isLoadingMoreRef.current) return;
      isLoadingMoreRef.current = true;
      const request = requestRef.current;
      void load(after).then((result) => {
        if (request !== requestRef.current) return;
        isLoadingMoreRef.current = false;
        setAnswer((prev) => ({
          key: listKey,
          result:
            result.status === "loaded" && prev?.result.status === "loaded"
              ? { ...result, items: [...prev.result.items, ...result.items] }
              : result,
        }));
      });
    },
    [listKey, load],
  );

  useEffect(() => {
    if (!open) return;
    loadFirstPage();
  }, [open, loadFirstPage]);

  const nextCursor =
    list.status === "loaded" && list.hasNextPage ? list.endCursor : null;

  useEffect(() => {
    if (!open || nextCursor === null) return;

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
  }, [open, nextCursor, loadMore]);

  function updateItems(update: (items: FollowListItem[]) => FollowListItem[]) {
    setAnswer((prev) =>
      prev?.result.status === "loaded"
        ? { ...prev, result: { ...prev.result, items: update(prev.result.items) } }
        : prev,
    );
  }

  function handleRetry() {
    setAnswer(null);
    loadFirstPage();
  }

  function handleRemoveFollower(targetUserId: number) {
    startTransition(async () => {
      const result = await removeFollower(targetUserId);
      if (result.success) {
        updateItems((items) => items.filter((item) => item.user.id !== targetUserId));
        toast.add({ title: t("removeFollowerSuccess"), type: "success" });
      } else {
        toast.add({ title: t("removeFollowerError"), type: "error" });
      }
    });
  }

  function handleFollowChange(itemUserId: number, change: FollowStateChange) {
    if (isOwnProfile && type === "following" && change.type === "unfollowed") {
      updateItems((items) => items.filter((item) => item.user.id !== itemUserId));
      return;
    }

    if (change.type !== "followed" && change.type !== "unfollowed") return;

    const nowFollowing = change.type === "followed";
    updateItems((items) =>
      items.map((item) =>
        item.user.id === itemUserId
          ? {
              ...item,
              user: {
                ...item.user,
                viewerFollowsUser: nowFollowing,
                ...(nowFollowing ? { viewerSentFollowRequest: null } : {}),
              },
            }
          : item,
      ),
    );
  }

  const title =
    type === "followers" ? t("followers") : t("followingLabel");

  const emptyMessage =
    type === "followers" ? t("noFollowersYet") : t("notFollowingAnyone");

  function renderContent() {
    if (list.status === "loading") {
      return (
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
      );
    }

    if (list.status === "private") {
      return (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Lock className="mb-2 size-8 text-muted-foreground" aria-hidden="true" />
          <TypographyP className="font-medium">{tPrivate("title")}</TypographyP>
          <TypographyMuted className="max-w-xs text-pretty">
            {tPrivate("description")}
          </TypographyMuted>
        </div>
      );
    }

    if (list.status === "error") {
      return (
        <div className="flex flex-col items-center justify-center gap-3 py-8">
          <TypographyMuted>{t("loadError")}</TypographyMuted>
          <Button variant="outline" size="sm" onClick={handleRetry}>
            {t("retry")}
          </Button>
        </div>
      );
    }

    if (list.items.length === 0) {
      return (
        <div className="flex items-center justify-center py-8">
          <TypographyMuted>{emptyMessage}</TypographyMuted>
        </div>
      );
    }

    return (
      <ul className="flex flex-col gap-1">
        {list.items.map((item) => (
          <li
            key={item.id}
            className="flex min-h-[44px] items-center gap-3 rounded-md px-2 py-2"
          >
            <Link
              href={`/user/${item.user.username}`}
              className="shrink-0"
              onClick={() => onOpenChange(false)}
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
                onClick={() => onOpenChange(false)}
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
                  handleFollowChange(item.user.id, change)
                }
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

        {nextCursor !== null ? (
          <div ref={sentinelRef} className="flex justify-center py-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        ) : null}
      </ul>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh]">
          <div aria-live="polite">{renderContent()}</div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
