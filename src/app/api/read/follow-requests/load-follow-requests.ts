import { readFor } from "@/lib/graphql/read-for";
import { FollowRequestsDocument, type FollowRequestsQueryVariables } from "./follow-requests.generated";

export function loadFollowRequests(variables: FollowRequestsQueryVariables) {
  return readFor("person", FollowRequestsDocument, variables, ({ followRequests }) => followRequests);
}
