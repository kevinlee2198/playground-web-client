"use client";

import { getInitials } from "@/components/ui/user-avatar";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
} from "@/components/ui/avatar";
import { TypographySmall } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { FollowingAvatarsFragment } from "./following-avatars.generated";

interface FollowingAvatarsProps {
  followingUsers: FollowingAvatarsFragment;
  viewerPlayed: boolean;
}

export function FollowingAvatars({ followingUsers, viewerPlayed }: FollowingAvatarsProps) {
  const t = useTranslations();

  const { nodes } = followingUsers;

  if (nodes.length === 0 && !viewerPlayed) return null;

  function buildSummaryText(): string {
    if (nodes.length === 0) {
      return t("feed.youPlayed");
    }

    const name0 = nodes[0].displayName;

    if (nodes.length === 1) {
      return `${name0} ${t("feed.played")}`;
    }

    const name1 = nodes[1].displayName;

    if (nodes.length === 2) {
      return `${name0} ${t("feed.and")} ${name1} ${t("feed.played")}`;
    }

    return `${name0}, ${name1}, ${t("feed.and")} ${t("feed.others")} ${t("feed.played")}`;
  }

  const summaryText = buildSummaryText();

  const visibleUsers = nodes.slice(0, 3);

  return (
    <div className="flex items-center gap-3">
      {visibleUsers.length > 0 ? (
        <AvatarGroup>
          {visibleUsers.map((user) => (
            <Avatar key={user.id} size="sm">
              {user.profilePicture?.__typename === "ImageResource" &&
              user.profilePicture.thumbnailUrl ? (
                <AvatarImage
                  src={user.profilePicture.thumbnailUrl}
                  alt={user.displayName}
                />
              ) : null}
              <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
            </Avatar>
          ))}
        </AvatarGroup>
      ) : null}
      <TypographySmall className="text-muted-foreground font-normal">
        {summaryText}
      </TypographySmall>
    </div>
  );
}
