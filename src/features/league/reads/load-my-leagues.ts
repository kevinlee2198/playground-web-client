import { readFor } from "@/lib/graphql/read-for";
import { MyLeaguesDocument, type MyLeaguesQueryVariables } from "./my-leagues.generated";

export function loadMyLeagues(variables: MyLeaguesQueryVariables) {
  return readFor("person", MyLeaguesDocument, variables, ({ myLeagues }) => myLeagues);
}
