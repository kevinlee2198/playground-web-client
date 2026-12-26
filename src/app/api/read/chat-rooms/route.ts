import { readFor, readRoute } from "@/lib/graphql/read-for";
import { ChatRoomsDocument, type ChatRoomsQueryVariables } from "./chat-rooms.generated";

export const GET = readRoute((variables: ChatRoomsQueryVariables) =>
  readFor("person", ChatRoomsDocument, variables, ({ chatRooms }) => chatRooms),
);
