import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/followers/route";

export const readFollowers = readFrom<typeof GET>("/api/read/followers");
