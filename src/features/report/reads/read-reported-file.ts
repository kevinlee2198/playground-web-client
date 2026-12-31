import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/reported-file/route";

export const readReportedFile = readFrom<typeof GET>("/api/read/reported-file");
