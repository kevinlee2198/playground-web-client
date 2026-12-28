import { readFor } from "@/lib/graphql/read-for";
import { ChatRoomsDocument, type ChatRoomsQueryVariables } from "./chat-rooms.generated";

export const loadChatRooms = (variables: ChatRoomsQueryVariables) =>
  readFor("person", ChatRoomsDocument, variables, ({ chatRooms }) => chatRooms);
