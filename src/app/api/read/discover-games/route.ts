import { readRoute } from "@/lib/graphql/read-for";
import { loadDiscoverGames } from "../games/load-games";

export const GET = readRoute(loadDiscoverGames);
