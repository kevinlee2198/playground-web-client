import { readRoute } from "@/lib/graphql/read-for";
import { loadMyLeagues } from "@/features/league/reads/load-my-leagues";

export const GET = readRoute(loadMyLeagues);
