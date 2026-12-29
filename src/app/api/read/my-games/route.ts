import { readRoute } from "@/lib/graphql/read-for";
import { loadMyGames } from "@/features/find-games/reads/load-games";

export const GET = readRoute(loadMyGames);
