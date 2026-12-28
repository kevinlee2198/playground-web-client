import { readRoute } from "@/lib/graphql/read-for";
import { loadFollowRequests } from "./load-follow-requests";

export const GET = readRoute(loadFollowRequests);
