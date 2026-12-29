import { readFor, readRoute } from "@/lib/graphql/read-for";
import { MutualFollowsDocument, type MutualFollowsQueryVariables } from "@/features/chat/reads/mutual-follows.generated";

export const GET = readRoute((variables: MutualFollowsQueryVariables) =>
  readFor("person", MutualFollowsDocument, variables, ({ mutualFollows }) => mutualFollows),
);
