import { loadScheduleDraft } from "@/features/league/reads/load-schedule-draft";
import { readRoute } from "@/lib/graphql/read-for";

export const GET = readRoute(loadScheduleDraft);
