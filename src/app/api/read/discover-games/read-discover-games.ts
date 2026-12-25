import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readDiscoverGames = readFrom<typeof GET>("/api/read/discover-games");
