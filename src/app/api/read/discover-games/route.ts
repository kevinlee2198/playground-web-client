import { readRoute } from "@/lib/graphql/read-for";
import { loadDiscoverGames } from "@/features/find-games/reads/load-games";

export const GET = readRoute(loadDiscoverGames);
