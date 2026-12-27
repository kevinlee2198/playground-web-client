import { readFor, readRoute } from "@/lib/graphql/read-for";
import { ChatMessagesDocument, type ChatMessagesQueryVariables } from "./chat-messages.generated";

export const GET = readRoute((variables: ChatMessagesQueryVariables) =>
  readFor("person", ChatMessagesDocument, variables, ({ chatRoom }) => chatRoom?.chatMessages),
);
