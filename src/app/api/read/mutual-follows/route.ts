import { readFor, readRoute } from "@/lib/graphql/read-for";
import { MutualFollowsDocument, type MutualFollowsQueryVariables } from "./mutual-follows.generated";

export const GET = readRoute((variables: MutualFollowsQueryVariables) =>
  readFor("person", MutualFollowsDocument, variables, ({ mutualFollows }) => mutualFollows),
);
