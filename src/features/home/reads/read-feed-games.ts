import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/feed-games/route";

export const readFeedGames = readFrom<typeof GET>("/api/read/feed-games");
