import { readFor } from "@/lib/graphql/read-for";
import { NextGamesDocument } from "./next-games.generated";

export function loadNextGames() {
  return readFor("person", NextGamesDocument, {}, (lists) => lists);
}
