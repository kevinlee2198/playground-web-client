import { readFrom } from "@/lib/read-from";
import type { GET } from "./route";

export const readChatRoomMembers = readFrom<typeof GET>("/api/read/chat-room-members");
