import { readFor, readRoute } from "@/lib/graphql/read-for";
import {
  ChatRoomMembersDocument,
  type ChatRoomMembersQueryVariables,
} from "@/features/chat/reads/chat-room-members.generated";

export const GET = readRoute((variables: ChatRoomMembersQueryVariables) =>
  readFor("person", ChatRoomMembersDocument, variables, ({ chatRoom }) => chatRoom?.members),
);
