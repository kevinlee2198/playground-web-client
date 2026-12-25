import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readMyGames = readFrom<typeof GET>("/api/read/my-games");
