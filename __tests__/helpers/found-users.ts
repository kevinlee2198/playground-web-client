import type { SearchUsersResult } from "@/lib/types/user";

export function found(username: string, displayName: string, endCursor: string | null = null) {
  return {
    success: true,
    edges: [
      {
        cursor: username,
        node: {
          id: username,
          username,
          firstName: displayName,
          lastName: "",
          displayName,
          viewerFollowsUser: false,
          userFollowsViewer: false,
          viewerSentFollowRequest: null,
        },
      },
    ],
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  } satisfies SearchUsersResult;
}
