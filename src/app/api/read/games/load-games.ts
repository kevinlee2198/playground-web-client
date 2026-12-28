import { readFor } from "@/lib/graphql/read-for";
import { GamesDocument, type GamesQueryVariables } from "./games.generated";

export function loadDiscoverGames(variables: GamesQueryVariables) {
  return readFor("anyone", GamesDocument, variables, ({ games }) => games);
}

export function loadMyGames(variables: GamesQueryVariables) {
  return readFor("person", GamesDocument, variables, ({ games }) => games);
}
