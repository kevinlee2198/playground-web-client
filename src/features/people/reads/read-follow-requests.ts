import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/follow-requests/route";

export const readFollowRequests = readFrom<typeof GET>("/api/read/follow-requests");
