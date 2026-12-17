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

export interface FollowListUser {
  id: number;
  username: string;
  displayName: string;
  profilePicture: { __typename: string; thumbnailUrl?: string | null } | null;
  viewerFollowsUser: boolean | null;
  userFollowsViewer: boolean | null;
  viewerSentFollowRequest: { id: string } | null;
}

export interface FollowListItem {
  id: string;
  user: FollowListUser;
}

export type FollowListResult =
  | {
      status: "loaded";
      items: FollowListItem[];
      hasNextPage: boolean;
      endCursor: string | null;
    }
  | { status: "private" }
  | { status: "error" };
