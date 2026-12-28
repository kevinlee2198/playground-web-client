import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/following/route";

export const readFollowing = readFrom<typeof GET>("/api/read/following");
