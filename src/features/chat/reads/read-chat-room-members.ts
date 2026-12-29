import { readFrom } from "@/lib/read-from";
import type { GET } from "@/app/api/read/chat-room-members/route";

export const readChatRoomMembers = readFrom<typeof GET>("/api/read/chat-room-members");
