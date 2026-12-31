import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/not-answered/route";

export const readNotAnswered = readFrom<typeof GET>("/api/read/not-answered");
