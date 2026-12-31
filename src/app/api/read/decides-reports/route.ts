import { readRoute } from "@/lib/graphql/read-for";
import { loadDecidesReports } from "@/features/report/reads/load-decides-reports";

export const GET = readRoute(loadDecidesReports);
