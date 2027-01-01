import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/group-games-of-day/route";

export const readGroupGamesOfDay = readFrom<typeof GET>("/api/read/group-games-of-day");
