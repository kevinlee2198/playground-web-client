import { readRoute } from "@/lib/graphql/read-for";
import { loadFeedGames } from "./load-feed-games";

export const GET = readRoute(loadFeedGames);
