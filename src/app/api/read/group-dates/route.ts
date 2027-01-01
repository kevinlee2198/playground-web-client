import { readRoute } from "@/lib/graphql/read-for";
import { loadGroupDates } from "@/features/group/reads/load-group-dates";

export const GET = readRoute(loadGroupDates);
