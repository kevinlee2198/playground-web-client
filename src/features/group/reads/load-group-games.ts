import { readFor } from "@/lib/graphql/read-for";
import { GroupGamesDocument, type GroupGamesQueryVariables } from "./group-games.generated";

export function loadGroupGames(variables: GroupGamesQueryVariables) {
  return readFor("person", GroupGamesDocument, variables, ({ group }) => group?.games);
}
