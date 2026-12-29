import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/mutual-follows/route";

export const readMutualFollows = readFrom<typeof GET>("/api/read/mutual-follows");
