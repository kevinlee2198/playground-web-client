import type { ProfileVisibility } from "@/graphql/enums.generated";

export interface FollowRelationship {
  viewerFollowsUser: boolean;
  userFollowsViewer: boolean;
  viewerSentFollowRequest: { id: string } | null;
}

export type FollowStateChange =
  | { type: "followed" }
  | { type: "requested"; requestId: string }
  | { type: "unfollowed" }
  | { type: "cancelled" };

export function isMutualFollow(rel: FollowRelationship): boolean {
  return rel.viewerFollowsUser && rel.userFollowsViewer;
}

export function canSeeFullProfile(
  profile: {
    profileVisibility: ProfileVisibility;
    viewerFollowsUser: boolean | null;
  },
  isOwnProfile: boolean,
): boolean {
  return (
    isOwnProfile ||
    profile.profileVisibility !== "PRIVATE" ||
    profile.viewerFollowsUser === true
  );
}
