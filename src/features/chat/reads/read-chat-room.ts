import { readFrom } from "@/lib/read-from";
import type { ChatRoomQuery } from "./chat-room.generated";
import type { GET } from "@/app/api/read/chat-room/route";

export type ChatRoom = NonNullable<ChatRoomQuery["chatRoom"]>;

export const readChatRoom = readFrom<typeof GET>("/api/read/chat-room");
