import type { Page } from "@playwright/test";
import type { ChatRoomNode } from "@/features/chat/reads/read-chat-rooms";
import type { ChatMessageFragment } from "@/features/chat/message-list.generated";
import { ChatEventsDocument } from "@/features/chat/chat-events.generated";
import { UnreadChatsDocument } from "@/features/chat/unread-chats.generated";
import { firstEvent, serveLiveEvents } from "./live-events";

export async function serveChatEvents(page: Page, unreadChatRoomCount = 0) {
  const live = await serveLiveEvents(page, [
    firstEvent(ChatEventsDocument, { chatEvents: { __typename: "ChatEventsStartedEvent" } }),
    firstEvent(UnreadChatsDocument, {
      chatEvents: { __typename: "ChatEventsStartedEvent", unreadChatRoomCount },
    }),
  ]);

  return {
    ...live,
    async memberRemoved(chatRoomId: string, userId: string) {
      const { event } = await live.subscription(ChatEventsDocument);
      event({
        chatEvents: {
          __typename: "ChatRoomMemberRemovedEvent",
          chatRoomId,
          chatRoom: null,
          userId,
        },
      });
    },
    async messageSent(room: ChatRoomNode, chatMessage: ChatMessageFragment) {
      const { event } = await live.subscription(ChatEventsDocument);
      event({
        chatEvents: {
          __typename: "ChatMessageSentEvent",
          chatRoomId: room.id,
          chatRoom: {
            ...room,
            lastMessageDate: chatMessage.createdDate,
            lastMessage: chatMessage,
          },
          chatMessage,
        },
      });
    },
  };
}
