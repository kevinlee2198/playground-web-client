"use client";

import { FollowButton } from "@/components/profile/follow-button";
import { FollowsYouBadge } from "@/components/profile/follows-you-badge";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { Link, useRouter } from "@/i18n/navigation";
import { useRef } from "react";
import type { UserSearchResultFragment } from "./user-search-result.generated";

interface UserSearchResultProps {
  user: UserSearchResultFragment;
  isAuthenticated: boolean;
  onFollowChange: () => void;
  readAgain?: () => void;
}

export function userSearchResultId(userId: string) {
  return `user-search-result-${userId}`;
}

export function UserSearchResult({
  user,
  isAuthenticated,
  onFollowChange,
  readAgain,
}: UserSearchResultProps) {
  const showFollowControls =
    isAuthenticated && user.viewerFollowsUser !== null;
  const router = useRouter();
  const rowRef = useRef<HTMLDivElement>(null);

  function handleFollowChange() {
    onFollowChange();
    const isRowGone = !rowRef.current;
    if (isRowGone) router.refresh();
  }

  return (
    <div
      ref={rowRef}
      id={userSearchResultId(user.id)}
      className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted"
    >
      <Link
        href={`/user/${user.username}`}
        className="flex min-w-0 flex-1 flex-col"
      >
        <TypographySmall as="span" className="truncate leading-5">
          {user.displayName}
        </TypographySmall>
        <TypographyMuted as="span" className="truncate text-xs">
          @{user.username}
        </TypographyMuted>
      </Link>

      {showFollowControls && (
        <div className="flex shrink-0 items-center gap-2">
          {user.userFollowsViewer === true && <FollowsYouBadge />}
          <FollowButton user={user} onFollowChange={handleFollowChange} readAgain={readAgain} />
        </div>
      )}
    </div>
  );
}
