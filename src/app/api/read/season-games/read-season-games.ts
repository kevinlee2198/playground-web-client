import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readSeasonGames = readFrom<typeof GET>("/api/read/season-games");
