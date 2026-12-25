import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readFollowers = readFrom<typeof GET>("/api/read/followers");
