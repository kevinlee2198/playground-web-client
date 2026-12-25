import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readFeedGames = readFrom<typeof GET>("/api/read/feed-games");
