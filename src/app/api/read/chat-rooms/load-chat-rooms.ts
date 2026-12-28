import { readFor } from "@/lib/graphql/read-for";
import { ChatRoomsDocument, type ChatRoomsQueryVariables } from "./chat-rooms.generated";

export function loadChatRooms(variables: ChatRoomsQueryVariables) {
  return readFor("person", ChatRoomsDocument, variables, ({ chatRooms }) => chatRooms);
}
