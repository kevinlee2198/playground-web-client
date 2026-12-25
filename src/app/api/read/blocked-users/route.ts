import { readFor, readRoute } from "@/lib/graphql/read-for";
import { BlockedUsersDocument, type BlockedUsersQueryVariables } from "./blocked-users.generated";

export const GET = readRoute((variables: BlockedUsersQueryVariables) =>
  readFor("person", BlockedUsersDocument, variables, ({ blockedUsers }) => blockedUsers),
);
