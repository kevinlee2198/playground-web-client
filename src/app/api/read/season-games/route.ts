import { readRoute } from "@/lib/graphql/read-for";
import { loadSeasonGames } from "@/features/league/reads/load-season-games";

export const GET = readRoute(loadSeasonGames);
