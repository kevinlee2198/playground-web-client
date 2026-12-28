import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";

export function mockFoundUser(
  overrides?: Partial<UserSearchResultFragment>,
): UserSearchResultFragment {
  return {
    id: "found",
    username: "founduser",
    firstName: "Found",
    lastName: "User",
    displayName: "Found User",
    viewerFollowsUser: null,
    userFollowsViewer: null,
    viewerSentFollowRequest: null,
    canSendMessage: false,
    ...overrides,
  };
}

export function mockFoundUsers(
  users: UserSearchResultFragment[] = [mockFoundUser()],
): SearchUsersQuery["searchUsers"] {
  return {
    edges: users.map((node) => ({ node })),
    pageInfo: { hasNextPage: false, endCursor: null },
  };
}
