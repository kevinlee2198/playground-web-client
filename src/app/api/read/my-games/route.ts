import { readRoute } from "@/lib/graphql/read-for";
import { loadMyGames } from "../games/load-games";

export const GET = readRoute(loadMyGames);
