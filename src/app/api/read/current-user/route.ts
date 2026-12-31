import { loadCurrentUser } from "@/components/auth/reads/load-current-user";
import { readRoute } from "@/lib/graphql/read-for";

export const GET = readRoute(loadCurrentUser);
