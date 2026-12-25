import { readFor, readRoute } from "@/lib/graphql/read-for";
import { SearchUsersDocument, type SearchUsersQueryVariables } from "./search-users.generated";

export const GET = readRoute((variables: SearchUsersQueryVariables) =>
  readFor("anyone", SearchUsersDocument, variables, ({ searchUsers }) => searchUsers),
);
