import { readRoute } from "@/lib/graphql/read-for";
import { loadReportDecisions } from "@/features/report/reads/load-report-decisions";

export const GET = readRoute(loadReportDecisions);
