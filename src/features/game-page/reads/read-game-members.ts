import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/game-members/route";

export const readGameMembers = readFrom<typeof GET>("/api/read/game-members");
