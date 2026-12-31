import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/decides-reports/route";

export const readDecidesReports = readFrom<typeof GET>("/api/read/decides-reports");
