import { readFor } from "@/lib/graphql/read-for";
import { BlockedUsersDocument, type BlockedUsersQueryVariables } from "./blocked-users.generated";

export function loadBlockedUsers(variables: BlockedUsersQueryVariables) {
  return readFor("person", BlockedUsersDocument, variables, ({ blockedUsers }) => blockedUsers);
}
