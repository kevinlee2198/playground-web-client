import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/report-decisions/route";

export const readReportDecisions = readFrom<typeof GET>("/api/read/report-decisions");
