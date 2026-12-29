import { readRoute } from "@/lib/graphql/read-for";
import { loadChatRooms } from "@/features/chat/reads/load-chat-rooms";

export const GET = readRoute(loadChatRooms);
