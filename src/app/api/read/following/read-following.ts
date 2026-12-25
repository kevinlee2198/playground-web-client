import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readFollowing = readFrom<typeof GET>("/api/read/following");
