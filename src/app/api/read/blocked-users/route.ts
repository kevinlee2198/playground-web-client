import { readRoute } from "@/lib/graphql/read-for";
import { loadBlockedUsers } from "./load-blocked-users";

export const GET = readRoute(loadBlockedUsers);
