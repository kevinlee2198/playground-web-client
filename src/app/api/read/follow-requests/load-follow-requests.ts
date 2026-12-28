import { readFor } from "@/lib/graphql/read-for";
import { FollowRequestsDocument, type FollowRequestsQueryVariables } from "./follow-requests.generated";

export const loadFollowRequests = (variables: FollowRequestsQueryVariables) =>
  readFor("person", FollowRequestsDocument, variables, ({ followRequests }) => followRequests);
