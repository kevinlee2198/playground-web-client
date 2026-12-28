import { readFor } from "@/lib/graphql/read-for";
import { SeasonGamesDocument, type SeasonGamesQueryVariables } from "./season-games.generated";

export function loadSeasonGames(variables: SeasonGamesQueryVariables) {
  return readFor("anyone", SeasonGamesDocument, variables, ({ league }) => league?.season?.games);
}
