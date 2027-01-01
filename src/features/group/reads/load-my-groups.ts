import { readFor } from "@/lib/graphql/read-for";
import { MyGroupsDocument, type MyGroupsQueryVariables } from "./my-groups.generated";

export function loadMyGroups(variables: MyGroupsQueryVariables) {
  return readFor("person", MyGroupsDocument, variables, ({ myGroups }) => myGroups);
}
