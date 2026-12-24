import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readCurrentUser = readFrom<typeof GET>("/api/read/current-user");
