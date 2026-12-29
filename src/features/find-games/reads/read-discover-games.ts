import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/discover-games/route";

export const readDiscoverGames = readFrom<typeof GET>("/api/read/discover-games");
