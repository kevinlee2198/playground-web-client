import type { NextFixture } from "next/experimental/testmode/playwright";
import { ChatViewerDocument } from "@/app/[locale]/chat/chat-viewer.generated";
import { ChatMessagesDocument } from "@/app/api/read/chat-messages/chat-messages.generated";
import { ChatRoomDocument } from "@/app/api/read/chat-room/chat-room.generated";
import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { ChatRoomsDocument } from "@/app/api/read/chat-rooms/chat-rooms.generated";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { ReadChatRoomDocument, SendChatMessageDocument } from "@/components/chat/actions.generated";
import type { ChatMessageFragment } from "@/components/chat/message-list.generated";
import { answer } from "./graphql-mock";
import {
  CHAT_CURRENT_USER,
  mockChatRoomListNode,
  mockMediaMessage,
  mockTextMessage,
} from "./mock-data/chat";
import { buildConnection } from "./mock-data/connection";
import { TEST_BACKEND_USER_ID } from "./test-ids";

export function answerChatViewer(next: NextFixture) {
  next.onFetch(answer(ChatViewerDocument, () => ({ data: { me: { id: TEST_BACKEND_USER_ID } } })));
}

export function answerChatPage(
  next: NextFixture,
  { rooms = [mockChatRoomListNode()] }: { rooms?: ChatRoomNode[] } = {},
) {
  answerChatViewer(next);
  next.onFetch(answer(ChatRoomsDocument, () => ({ data: { chatRooms: buildConnection(rooms) } })));
}

interface Conversation {
  room: ChatRoom;
  messages?: ChatMessageFragment[];
  older?: Promise<ChatMessageFragment[]>;
}

export function messagesPage(messages: ChatMessageFragment[], startCursor: string | null = null) {
  return {
    data: {
      chatRoom: {
        chatMessages: {
          edges: messages.map((node) => ({ node })),
          pageInfo: { hasPreviousPage: startCursor !== null, startCursor },
        },
      },
    },
  };
}

export function answerMarkingAsRead(next: NextFixture) {
  next.onFetch(
    answer(
      ReadChatRoomDocument,
      () => ({ data: { readChatRoom: { __typename: "ReadChatRoomResponse" as const } } }),
      { optional: true },
    ),
  );
}

export function answerSending(next: NextFixture, gate?: Promise<void>) {
  next.onFetch(
    answer(SendChatMessageDocument, async ({ input: { textMessage, mediaMessage } }) => {
      await gate;
      const chatMessage = mediaMessage
        ? mockMediaMessage({ id: "msg-sent", caption: mediaMessage.caption ?? null })
        : mockTextMessage({
            id: "msg-sent",
            content: textMessage?.content,
            user: CHAT_CURRENT_USER,
          });
      return {
        data: {
          sendChatMessage: { __typename: "SendChatMessageResponse" as const, chatMessage },
        },
      };
    }),
  );
}

export function answerConversations(next: NextFixture, conversations: Conversation[]) {
  answerMarkingAsRead(next);
  const conversationOf = (roomId: string) => {
    const conversation = conversations.find(({ room }) => room.id === roomId);
    if (!conversation) throw new Error(`No conversation ${roomId}`);
    return conversation;
  };
  next.onFetch(
    answer(ChatRoomDocument, ({ id }) => ({ data: { chatRoom: conversationOf(id).room } })),
  );
  next.onFetch(
    answer(ChatMessagesDocument, async ({ chatRoomId, before }) => {
      const { messages = [], older } = conversationOf(chatRoomId);
      if (before) return messagesPage((await older) ?? []);
      return messagesPage(messages, older ? "before-the-first" : null);
    }),
  );
}
