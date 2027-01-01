import { readRoute } from "@/lib/graphql/read-for";
import { loadMyGroups } from "@/features/group/reads/load-my-groups";

export const GET = readRoute(loadMyGroups);
