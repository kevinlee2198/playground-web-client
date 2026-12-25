import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readGameInvitations = readFrom<typeof GET>("/api/read/game-invitations");
