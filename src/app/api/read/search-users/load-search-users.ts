import { readFor } from "@/lib/graphql/read-for";
import { SearchUsersDocument, type SearchUsersQueryVariables } from "./search-users.generated";

export function loadSearchUsers(variables: SearchUsersQueryVariables) {
  return readFor("anyone", SearchUsersDocument, variables, ({ searchUsers }) => searchUsers);
}
