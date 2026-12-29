import { readRoute } from "@/lib/graphql/read-for";
import { loadSearchUsers } from "@/features/search/reads/load-search-users";

export const GET = readRoute(loadSearchUsers);
