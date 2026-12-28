import { readRoute } from "@/lib/graphql/read-for";
import { loadFeedGames } from "@/features/home/reads/load-feed-games";

export const GET = readRoute(loadFeedGames);
