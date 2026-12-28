import { readFor } from "@/lib/graphql/read-for";
import { SearchUsersDocument, type SearchUsersQueryVariables } from "./search-users.generated";

export const loadSearchUsers = (variables: SearchUsersQueryVariables) =>
  readFor("anyone", SearchUsersDocument, variables, ({ searchUsers }) => searchUsers);
