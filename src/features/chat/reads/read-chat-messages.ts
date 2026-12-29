import { readFrom } from "@/lib/read-from";
import type { ChatMessagesQuery } from "./chat-messages.generated";
import type { GET } from "@/app/api/read/chat-messages/route";

export type ChatMessagesPage = NonNullable<ChatMessagesQuery["chatRoom"]>["chatMessages"];

export const readChatMessages = readFrom<typeof GET>("/api/read/chat-messages");
