import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readGameMedia = readFrom<typeof GET>("/api/read/game-media");
