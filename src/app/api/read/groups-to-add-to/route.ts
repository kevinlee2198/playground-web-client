import { readRoute } from "@/lib/graphql/read-for";
import { loadGroupsToAddTo } from "@/features/game-page/reads/load-groups-to-add-to";

export const GET = readRoute(loadGroupsToAddTo);
