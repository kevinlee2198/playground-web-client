import { readFor, readRoute } from "@/lib/graphql/read-for";
import { FollowingDocument, type FollowingQueryVariables } from "@/features/people/reads/following.generated";

export const GET = readRoute((variables: FollowingQueryVariables) =>
  readFor("anyone", FollowingDocument, variables, ({ user }) => user?.following),
);
