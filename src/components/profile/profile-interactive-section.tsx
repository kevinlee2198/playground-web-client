"use client";

import type { FollowStateChange } from "@/lib/types/follow";
import { useState } from "react";
import { FollowActions } from "./follow-actions";
import { FollowCounts } from "./follow-counts";

interface ProfileInteractiveSectionProps {
  userId: string;
  displayName: string;
  initialFollowerCount: number;
  initialFollowingCount: number;
  initialViewerFollowsUser: boolean;
  initialUserFollowsViewer: boolean;
  initialViewerSentFollowRequest: { id: string } | null;
  profileVisible: boolean;
  isOwnProfile: boolean;
}

export function ProfileInteractiveSection({
  userId,
  displayName,
  initialFollowerCount,
  initialFollowingCount,
  initialViewerFollowsUser,
  initialUserFollowsViewer,
  initialViewerSentFollowRequest,
  profileVisible,
  isOwnProfile,
}: ProfileInteractiveSectionProps) {
  const [followerCount, setFollowerCount] = useState(initialFollowerCount);

  function handleFollowChange(change: FollowStateChange) {
    if (change.type === "followed") {
      setFollowerCount((prev) => prev + 1);
    } else if (change.type === "unfollowed") {
      setFollowerCount((prev) => prev - 1);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <FollowCounts
        userId={userId}
        followerCount={followerCount}
        followingCount={initialFollowingCount}
        isOwnProfile={isOwnProfile}
        listsVisible={profileVisible}
      />
      {!isOwnProfile ? (
        <FollowActions
          userId={userId}
          displayName={displayName}
          viewerFollowsUser={initialViewerFollowsUser}
          userFollowsViewer={initialUserFollowsViewer}
          initialViewerSentFollowRequest={initialViewerSentFollowRequest}
          onFollowChange={handleFollowChange}
        />
      ) : null}
    </div>
  );
}
