import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/group-dates/route";

export const readGroupDates = readFrom<typeof GET>("/api/read/group-dates");
