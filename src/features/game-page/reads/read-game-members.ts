import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readGameMembers = readFrom<typeof GET>("/api/read/game-members");
