import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readBlockedUsers = readFrom<typeof GET>("/api/read/blocked-users");
