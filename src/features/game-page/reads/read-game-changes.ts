import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/game-changes/route";

export const readGameChanges = readFrom<typeof GET>("/api/read/game-changes");
