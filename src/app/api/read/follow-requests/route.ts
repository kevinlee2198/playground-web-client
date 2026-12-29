import { readRoute } from "@/lib/graphql/read-for";
import { loadFollowRequests } from "@/features/people/reads/load-follow-requests";

export const GET = readRoute(loadFollowRequests);
