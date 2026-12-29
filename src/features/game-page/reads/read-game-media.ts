import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/game-media/route";

export const readGameMedia = readFrom<typeof GET>("/api/read/game-media");
