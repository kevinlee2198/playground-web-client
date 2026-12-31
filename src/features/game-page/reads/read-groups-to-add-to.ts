import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/groups-to-add-to/route";

export const readGroupsToAddTo = readFrom<typeof GET>("/api/read/groups-to-add-to");
