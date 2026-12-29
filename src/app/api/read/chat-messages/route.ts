import { readFor, readRoute } from "@/lib/graphql/read-for";
import { ChatMessagesDocument, type ChatMessagesQueryVariables } from "@/features/chat/reads/chat-messages.generated";

export const GET = readRoute((variables: ChatMessagesQueryVariables) =>
  readFor("person", ChatMessagesDocument, variables, ({ chatRoom }) => chatRoom?.chatMessages),
);
