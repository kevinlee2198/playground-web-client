export interface UserSearchNode {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  displayName: string;
  /** null when unauthenticated */
  viewerFollowsUser: boolean | null;
  userFollowsViewer: boolean | null;
  viewerSentFollowRequest: { id: string } | null;
}

export interface SearchUsersResult {
  success: boolean;
  edges: UserSearchEdge[] | null;
  pageInfo: SearchPageInfo | null;
  error: string | null;
}

export interface UserSearchEdge {
  cursor: string;
  node: UserSearchNode;
}

export interface SearchPageInfo {
  hasNextPage: boolean;
  endCursor: string | null;
}
