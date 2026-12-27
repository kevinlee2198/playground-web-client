import { readFrom } from "@/lib/read-from";
import type { ChatRoomsQuery } from "./chat-rooms.generated";
import type { GET } from "./route";

export type ChatRoomsPage = ChatRoomsQuery["chatRooms"];
export type ChatRoomEdge = ChatRoomsPage["edges"][number];
export type ChatRoomNode = ChatRoomEdge["node"];

export const readChatRooms = readFrom<typeof GET>("/api/read/chat-rooms");
