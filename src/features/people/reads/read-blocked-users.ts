import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/blocked-users/route";

export const readBlockedUsers = readFrom<typeof GET>("/api/read/blocked-users");
