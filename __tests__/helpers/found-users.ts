import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import type { ReadResult } from "@/lib/graphql/read-for";

export type SearchAnswer = ReadResult<SearchUsersQuery["searchUsers"]>;

export function foundPeople(...people: UserSearchResultFragment[]) {
  return {
    kind: "loaded",
    data: {
      edges: people.map((node) => ({ node })),
      pageInfo: { hasNextPage: false, endCursor: null },
    },
  } satisfies SearchAnswer;
}

export function found(username: string, displayName: string, endCursor: string | null = null) {
  const { kind, data } = foundPeople({
    id: username,
    username,
    firstName: displayName,
    lastName: "",
    displayName,
    viewerFollowsUser: false,
    userFollowsViewer: false,
    viewerSentFollowRequest: null,
    canSendMessage: false,
  });
  return {
    kind,
    data: { ...data, pageInfo: { hasNextPage: endCursor !== null, endCursor } },
  } satisfies SearchAnswer;
}
