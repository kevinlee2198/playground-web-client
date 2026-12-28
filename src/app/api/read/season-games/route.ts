import { readRoute } from "@/lib/graphql/read-for";
import { loadSeasonGames } from "./load-season-games";

export const GET = readRoute(loadSeasonGames);
