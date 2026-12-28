"use client";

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
import { useChange } from "@/hooks/use-change";
import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { type Page, useNextPages } from "@/hooks/use-next-pages";
import { Link, useRouter } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { MoreVertical, UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { removeFollower } from "./actions";
import { type Follow, FollowButton, useFollow } from "./follow-button";
import type { FollowListUserFragment } from "./follow-list-dialog.generated";
import { FollowsYouBadge } from "./follows-you-badge";

interface FollowEdge {
  node: { id: string; user: FollowListUserFragment };
}

type FollowListType = "followers" | "following";

const READ = { followers: readFollowers, following: readFollowing };

function followRowId(followId: string) {
  return `follow-${followId}`;
}

interface FollowListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  type: FollowListType;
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
  const [reading, setReading] = useState(0);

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
            reading={reading}
            onReadAgain={() => setReading((count) => count + 1)}
            onClose={() => onOpenChange(false)}
          />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

interface FollowListProps {
  userId: string;
  type: FollowListType;
  isOwnProfile: boolean;
  titleId: string;
  onReadAgain: () => void;
  onClose: () => void;
}

interface FirstRead {
  answered: number | null;
  firstPage: Page<FollowEdge> | null;
  failure: "signIn" | "notFound" | "failed" | null;
}

const NOTHING_READ: FirstRead = { answered: null, firstPage: null, failure: null };

function FollowList({ reading, ...list }: FollowListProps & { reading: number }) {
  const { userId, type, titleId, onReadAgain } = list;
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("profile.errors");
  const [{ answered, firstPage, failure }, setRead] = useState(NOTHING_READ);

  useEffect(() => {
    const request = new AbortController();
    void READ[type]({ userId }, request.signal).then((result) => {
      if (request.signal.aborted) return;
      setRead((shown) => {
        if (result.kind === "loaded") {
          return { answered: reading, firstPage: result.data, failure: null };
        }
        return {
          answered: reading,
          firstPage: result.kind === "notFound" ? null : shown.firstPage,
          failure: result.kind,
        };
      });
    });
    return () => request.abort();
  }, [userId, type, reading]);

  const isLoading = !firstPage && !failure;
  const isEmpty = firstPage?.edges.length === 0 && !firstPage.pageInfo.hasNextPage;

  return (
    <>
      <div aria-live="polite">
        {isLoading ? (
          <TypographyMuted className="sr-only">{tCommon("pending.loading")}</TypographyMuted>
        ) : null}

        {failure === "notFound" ? (
          <TypographyMuted className="py-8 text-center">{tErrors("notFound")}</TypographyMuted>
        ) : null}

        {isEmpty ? <NobodyHere type={type} /> : null}
      </div>

      {failure && failure !== "notFound" ? (
        <LoadError
          headingId={titleId}
          onRetry={onReadAgain}
          isLoading={answered !== reading}
          failure={failure}
        />
      ) : null}

      {isLoading ? (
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

      {firstPage && !isEmpty ? (
        <FollowPages
          {...list}
          firstPage={firstPage}
          onNotFound={() => setRead({ answered: reading, firstPage: null, failure: "notFound" })}
        />
      ) : null}
    </>
  );
}

function NobodyHere({ type }: { type: FollowListType }) {
  const t = useTranslations("follow");
  return (
    <TypographyMuted className="py-8 text-center">
      {type === "followers" ? t("noFollowersYet") : t("notFollowingAnyone")}
    </TypographyMuted>
  );
}

interface FollowPagesProps extends FollowListProps {
  firstPage: Page<FollowEdge>;
  onNotFound: () => void;
}

function FollowPages({
  firstPage,
  userId,
  type,
  isOwnProfile,
  titleId,
  onNotFound,
  onReadAgain,
  onClose,
}: FollowPagesProps) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const shownFirstPageRef = useRef(firstPage);
  useEffect(() => {
    shownFirstPageRef.current = firstPage;
  }, [firstPage]);
  const { edges, ...endOfList } = useNextPages(firstPage, async (after) => {
    const result = await READ[type]({ userId, after });
    if (result.kind === "notFound" && shownFirstPageRef.current === firstPage) {
      if (pagesRef.current?.contains(document.activeElement)) focusHeading(titleId);
      onNotFound();
    }
    return result;
  });
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const follows = edges.filter(({ node }) => !removedIds.includes(node.id));
  const lastFollow = follows.at(-1)?.node;

  return (
    <div ref={pagesRef}>
      <div aria-live="polite">
        {!lastFollow && !endOfList.hasNextPage ? <NobodyHere type={type} /> : null}
      </div>

      {lastFollow ? (
        <ul className="flex flex-col gap-1">
          {follows.map(({ node: { id, user } }) => (
            <FollowRow
              key={id}
              id={followRowId(id)}
              user={user}
              isOwnProfile={isOwnProfile}
              isRemovable={isOwnProfile && type === "followers"}
              titleId={titleId}
              onRemoved={() => setRemovedIds((ids) => [...ids, id])}
              onReadAgain={onReadAgain}
              onClose={onClose}
            />
          ))}
        </ul>
      ) : null}

      {endOfList.hasNextPage ? (
        <EndOfList
          {...endOfList}
          headingId={lastFollow ? followRowId(lastFollow.id) : titleId}
        />
      ) : null}
    </div>
  );
}

interface FollowRowProps {
  id: string;
  user: FollowListUserFragment;
  isOwnProfile: boolean;
  isRemovable: boolean;
  titleId: string;
  onRemoved: () => void;
  onReadAgain: () => void;
  onClose: () => void;
}

function FollowRow({
  id,
  user,
  isOwnProfile,
  isRemovable,
  titleId,
  onRemoved,
  onReadAgain,
  onClose,
}: FollowRowProps) {
  const t = useTranslations("follow");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const rowRef = useFocusAfterRow(titleId);
  const [{ viewerFollowsUser }, setFollow] = useFollow(user);
  const [isRemoving, send] = useChange();

  function handleFollowChange(follow: Follow) {
    setFollow(follow);
    const isRowGone = !rowRef.current;
    if (isOwnProfile || isRowGone) router.refresh();
    if (isRowGone) onReadAgain();
  }

  function handleRemove() {
    send((owner) => removeFollower(owner, user.id), {
      worked: onRemoved,
      readAgain: onReadAgain,
    });
  }

  return (
    <li
      ref={rowRef}
      id={id}
      className="flex min-h-[44px] flex-wrap items-center gap-3 rounded-md px-2 py-2"
    >
      <Link
        href={`/user/${user.username}`}
        className="shrink-0"
        onNavigate={onClose}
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
          onNavigate={onClose}
        >
          {user.displayName}
        </Link>
        {user.userFollowsViewer && !viewerFollowsUser ? (
          <FollowsYouBadge className="shrink-0" />
        ) : null}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        {viewerFollowsUser !== null && !user.canUpdate ? (
          <FollowButton
            user={user}
            onFollowChange={handleFollowChange}
            readAgain={onReadAgain}
          />
        ) : null}

        {isRemovable ? (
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
                onClick={handleRemove}
                disabled={isRemoving}
              >
                <UserMinus className="mr-2 h-4 w-4" />
                {tCommon("actions.remove")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </li>
  );
}
