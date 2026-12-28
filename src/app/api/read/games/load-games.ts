import { readFor } from "@/lib/graphql/read-for";
import { GamesDocument, type GamesQueryVariables } from "./games.generated";

export const loadDiscoverGames = (variables: GamesQueryVariables) =>
  readFor("anyone", GamesDocument, variables, ({ games }) => games);

export const loadMyGames = (variables: GamesQueryVariables) =>
  readFor("person", GamesDocument, variables, ({ games }) => games);
