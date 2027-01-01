import { readRoute } from "@/lib/graphql/read-for";
import { loadGroupGamesOfDay } from "@/features/game-page/reads/load-group-games-of-day";

export const GET = readRoute(loadGroupGamesOfDay);
