import { readFor, readRoute } from "@/lib/graphql/read-for";
import { ChatRoomDocument, type ChatRoomQueryVariables } from "@/features/chat/reads/chat-room.generated";

export const GET = readRoute((variables: ChatRoomQueryVariables) =>
  readFor("person", ChatRoomDocument, variables, ({ chatRoom }) => chatRoom),
);
