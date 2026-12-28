import { readRoute } from "@/lib/graphql/read-for";
import { loadChatRooms } from "./load-chat-rooms";

export const GET = readRoute(loadChatRooms);
