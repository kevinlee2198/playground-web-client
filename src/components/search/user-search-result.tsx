"use client";

import { FollowButton } from "@/components/profile/follow-button";
import { FollowsYouBadge } from "@/components/profile/follows-you-badge";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { UserSearchNode } from "@/lib/types/user";

interface UserSearchResultProps {
  user: UserSearchNode;
  isAuthenticated: boolean;
}

export function UserSearchResult({ user, isAuthenticated }: UserSearchResultProps) {
  const showFollowControls =
    isAuthenticated && user.viewerFollowsUser !== null;

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted">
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
          <FollowButton
            userId={user.id}
            displayName={user.displayName}
            initialViewerFollowsUser={user.viewerFollowsUser!}
            initialViewerSentFollowRequest={user.viewerSentFollowRequest}
          />
        </div>
      )}
    </div>
  );
}
