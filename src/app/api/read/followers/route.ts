import { readFor, readRoute } from "@/lib/graphql/read-for";
import { FollowersDocument, type FollowersQueryVariables } from "@/features/people/reads/followers.generated";

export const GET = readRoute((variables: FollowersQueryVariables) =>
  readFor("anyone", FollowersDocument, variables, ({ user }) => user?.followers),
);
