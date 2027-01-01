import { loadMembers } from "@/features/membership/reads/load-members";
import { readRoute } from "@/lib/graphql/read-for";

export const GET = readRoute(loadMembers);
