import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/game-invitations/route";

export const readGameInvitations = readFrom<typeof GET>("/api/read/game-invitations");
