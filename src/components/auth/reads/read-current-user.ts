import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/current-user/route";

export const readCurrentUser = readFrom<typeof GET>("/api/read/current-user");
