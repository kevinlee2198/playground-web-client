import { readRoute } from "@/lib/graphql/read-for";
import { loadBlockedUsers } from "@/features/people/reads/load-blocked-users";

export const GET = readRoute(loadBlockedUsers);
