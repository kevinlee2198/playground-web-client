import type { GET } from "@/app/api/read/schedule-draft/route";
import { readFrom } from "@/lib/read-from";

export const readScheduleDraft = readFrom<typeof GET>("/api/read/schedule-draft");
