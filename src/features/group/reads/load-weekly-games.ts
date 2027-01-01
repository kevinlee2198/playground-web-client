import { readFor } from "@/lib/graphql/read-for";
import { WeeklyGamesDocument, type WeeklyGamesQueryVariables } from "./weekly-games.generated";

export function loadWeeklyGames(variables: WeeklyGamesQueryVariables) {
  return readFor("person", WeeklyGamesDocument, variables, ({ group }) => group?.gameSeries);
}
