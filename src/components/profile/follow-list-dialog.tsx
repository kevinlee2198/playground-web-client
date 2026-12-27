"use client";

import { removeFollower } from "@/app/[locale]/user/[username]/actions";
import { readFollowers } from "@/app/api/read/followers/read-followers";
import { readFollowing } from "@/app/api/read/following/read-following";
import { EndOfList } from "@/components/playground/end-of-list";
import { LoadError } from "@/components/playground/load-error";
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
import { TypographyMuted } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import type { FollowStateChange } from "@/lib/types/follow";
import { MoreVertical, UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "@/components/ui/toast";
import { FollowButton } from "./follow-button";
import type { FollowListUserFragment } from "./follow-list-dialog.generated";
import { FollowsYouBadge } from "./follows-you-badge";

interface FollowEdge {
  node: { id: string; user: FollowListUserFragment };
}

function followRowId(followId: string) {
  return `follow-${followId}`;
}

interface FollowListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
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
  const t = useTranslations("follow");
  const titleId = useId();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle id={titleId}>
            {type === "followers" ? t("followers") : t("followingLabel")}
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh]">
          <FollowList
            key={`${userId}:${type}`}
            userId={userId}
            type={type}
            isOwnProfile={isOwnProfile}
            titleId={titleId}
            onClose={() => onOpenChange(false)}
          />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

interface FollowListProps {
  userId: string;
  type: "followers" | "following";
  isOwnProfile: boolean;
  titleId: string;
  onClose: () => void;
}

function FollowList({
  userId,
  type,
  isOwnProfile,
  titleId,
  onClose,
}: FollowListProps) {
  const t = useTranslations("follow");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("profile.errors");
  const [edges, setEdges] = useState<FollowEdge[]>([]);
  const [pageInfo, setPageInfo] = useState<ForwardPageInfo | null>(null);
  const [request, setRequest] = useState<{ after: string | null } | null>({ after: null });
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [isPending, startTransition] = useTransition();
  const contentRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const endOfListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!request) return;

    const reading = new AbortController();
    const read = type === "followers" ? readFollowers : readFollowing;
    void read({ userId, after: request.after }, reading.signal).then((result) => {
      if (reading.signal.aborted) return;
      setRequest(null);
      if (result.kind === "loaded") {
        setEdges((shown) => [...shown, ...result.data.edges]);
        setPageInfo(result.data.pageInfo);
        setFailure(null);
      } else if (result.kind === "notFound") {
        if (contentRef.current?.contains(document.activeElement)) focusHeading(titleId);
        setEdges([]);
        setPageInfo(null);
        setFailure(null);
        setIsNotFound(true);
      } else {
        setFailure(result.kind);
      }
    });
    return () => reading.abort();
  }, [userId, type, request, titleId]);

  const isReading = request !== null;
  const nextCursor = pageInfo?.hasNextPage ? pageInfo.endCursor : null;

  function readNext() {
    if (!isReading) setRequest({ after: nextCursor });
  }

  const onEndInView = useEffectEvent(() => {
    if (!failure) readNext();
  });

  useEffect(() => {
    if (!nextCursor || !endOfListRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) onEndInView();
      },
      { scrollMargin: "100px" },
    );
    observer.observe(endOfListRef.current);

    return () => observer.disconnect();
  }, [nextCursor]);

  function handleRemoveFollower(targetUserId: string, index: number) {
    startTransition(async () => {
      const result = await removeFollower(targetUserId);
      if (result.success) {
        const rows = listRef.current?.children;
        const neighbour = rows?.[index + 1] ?? rows?.[index - 1];
        const neighbourMenu = neighbour?.querySelector<HTMLElement>("[aria-haspopup=menu]");
        if (neighbourMenu) neighbourMenu.focus();
        else focusHeading(titleId);
        setEdges((shown) => shown.filter(({ node }) => node.user.id !== targetUserId));
        toast.add({ title: t("removeFollowerSuccess"), type: "success" });
      } else {
        toast.add({ title: t("removeFollowerError"), type: "error" });
      }
    });
  }

  function handleFollowChange(itemUserId: string, change: FollowStateChange) {
    if (change.type !== "followed" && change.type !== "unfollowed") return;

    const nowFollowing = change.type === "followed";
    setEdges((shown) =>
      shown.map((edge) =>
        edge.node.user.id === itemUserId
          ? {
              node: {
                ...edge.node,
                user: {
                  ...edge.node.user,
                  viewerFollowsUser: nowFollowing,
                  ...(nowFollowing ? { viewerSentFollowRequest: null } : {}),
                },
              },
            }
          : edge,
      ),
    );
  }

  const isFirstPageLoading = !pageInfo && !failure && !isNotFound;
  const emptyMessage =
    type === "followers" ? t("noFollowersYet") : t("notFollowingAnyone");

  return (
    <div ref={contentRef}>
      <div aria-live="polite">
        {isFirstPageLoading ? (
          <TypographyMuted className="sr-only">{tCommon("pending.loading")}</TypographyMuted>
        ) : null}

        {isNotFound ? (
          <div className="flex items-center justify-center py-8">
            <TypographyMuted>{tErrors("notFound")}</TypographyMuted>
          </div>
        ) : null}

        {pageInfo && edges.length === 0 && !nextCursor ? (
          <div className="flex items-center justify-center py-8">
            <TypographyMuted>{emptyMessage}</TypographyMuted>
          </div>
        ) : null}
      </div>

      {failure && !pageInfo ? (
        <LoadError
          headingId={titleId}
          onRetry={readNext}
          isLoading={isReading}
          failure={failure}
        />
      ) : null}

      {isFirstPageLoading ? (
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

      {edges.length > 0 ? (
        <ul ref={listRef} className="flex flex-col gap-1">
          {edges.map(({ node: { id, user } }, index) => (
            <li
              key={id}
              id={followRowId(id)}
              className="flex min-h-[44px] flex-wrap items-center gap-3 rounded-md px-2 py-2"
            >
              <Link
                href={`/user/${user.username}`}
                className="shrink-0"
                onClick={onClose}
              >
                <Avatar>
                  {user.profilePicture?.__typename === "ImageResource" &&
                  user.profilePicture.thumbnailUrl ? (
                    <AvatarImage
                      src={user.profilePicture.thumbnailUrl}
                      alt={user.displayName}
                    />
                  ) : null}
                  <AvatarFallback>
                    {getInitials(user.displayName)}
                  </AvatarFallback>
                </Avatar>
              </Link>

              <div className="flex min-w-24 flex-1 flex-wrap items-center gap-x-2">
                <Link
                  href={`/user/${user.username}`}
                  className="truncate font-medium text-sm hover:underline"
                  onClick={onClose}
                >
                  {user.displayName}
                </Link>
                {user.userFollowsViewer &&
                !user.viewerFollowsUser ? (
                  <FollowsYouBadge className="shrink-0" />
                ) : null}
              </div>

              <div className="ml-auto flex shrink-0 items-center gap-1">
                <FollowButton
                  userId={user.id}
                  displayName={user.displayName}
                  initialViewerFollowsUser={user.viewerFollowsUser ?? false}
                  initialViewerSentFollowRequest={user.viewerSentFollowRequest}
                  onFollowChange={(change) =>
                    handleFollowChange(user.id, change)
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
                            name: user.displayName,
                          })}
                        />
                      }
                    >
                      <MoreVertical className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem
                        onClick={() =>
                          handleRemoveFollower(user.id, index)
                        }
                        disabled={isPending}
                      >
                        <UserMinus className="mr-2 h-4 w-4" />
                        {tCommon("actions.remove")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {nextCursor ? (
        <EndOfList
          hasNextPage
          isPending={isReading}
          failure={failure}
          loadNextPage={readNext}
          endOfListRef={endOfListRef}
          headingId={edges.length > 0 ? followRowId(edges[edges.length - 1].node.id) : titleId}
        />
      ) : null}
    </div>
  );
}
