import { readFor } from "@/lib/graphql/read-for";
import { BlockedUsersDocument, type BlockedUsersQueryVariables } from "./blocked-users.generated";

export const loadBlockedUsers = (variables: BlockedUsersQueryVariables) =>
  readFor("person", BlockedUsersDocument, variables, ({ blockedUsers }) => blockedUsers);
