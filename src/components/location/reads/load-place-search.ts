import { readFor } from "@/lib/graphql/read-for";
import { PlaceSearchDocument, type PlaceSearchQueryVariables } from "./place-search.generated";

export function loadPlaceSearch(variables: PlaceSearchQueryVariables) {
  return readFor("anyone", PlaceSearchDocument, variables, ({ placeSearch }) => placeSearch);
}
