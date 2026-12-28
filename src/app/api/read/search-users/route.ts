import { readRoute } from "@/lib/graphql/read-for";
import { loadSearchUsers } from "./load-search-users";

export const GET = readRoute(loadSearchUsers);
