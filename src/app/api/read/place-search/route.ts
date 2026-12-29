import { readRoute } from "@/lib/graphql/read-for";
import { loadPlaceSearch } from "@/components/location/reads/load-place-search";

export const POST = readRoute(loadPlaceSearch);
