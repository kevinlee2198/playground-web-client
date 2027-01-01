import { readRoute } from "@/lib/graphql/read-for";
import { loadGroupGames } from "@/features/group/reads/load-group-games";

export const GET = readRoute(loadGroupGames);
