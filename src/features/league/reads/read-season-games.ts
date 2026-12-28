import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/season-games/route";

export const readSeasonGames = readFrom<typeof GET>("/api/read/season-games");
