import type { NextFixture } from "next/experimental/testmode/playwright";
import { ChatViewerDocument } from "@/app/[locale]/chat/chat-viewer.generated";
import { ChatRoomsDocument } from "@/app/api/read/chat-rooms/chat-rooms.generated";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { answer } from "./graphql-mock";
import { mockChatRoomListNode } from "./mock-data/chat";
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
