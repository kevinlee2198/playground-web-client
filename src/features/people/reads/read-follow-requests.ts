import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readFollowRequests = readFrom<typeof GET>("/api/read/follow-requests");
