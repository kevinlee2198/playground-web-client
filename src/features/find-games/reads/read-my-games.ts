import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/my-games/route";

export const readMyGames = readFrom<typeof GET>("/api/read/my-games");
