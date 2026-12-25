import { readFor, readRoute } from "@/lib/graphql/read-for";
import { FollowRequestsDocument, type FollowRequestsQueryVariables } from "./follow-requests.generated";

export const GET = readRoute((variables: FollowRequestsQueryVariables) =>
  readFor("person", FollowRequestsDocument, variables, ({ followRequests }) => followRequests),
);
