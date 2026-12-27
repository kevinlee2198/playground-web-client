import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import type { ChatRoomMemberRowFragment } from "@/components/chat/member-list-panel.generated";
import type { ChatMessage_TextChatMessage_Fragment } from "@/components/chat/message-list.generated";
import { OTHER_USER_ID, TEST_BACKEND_USER_ID } from "../test-ids";
import { buildConnection } from "./connection";

export const CHAT_CURRENT_USER = {
  id: TEST_BACKEND_USER_ID,
  firstName: "Test",
  lastName: "User",
  displayName: "Test User",
};

export const CHAT_OTHER_USER = {
  id: OTHER_USER_ID,
  firstName: "Other",
  lastName: "Person",
  displayName: "Other Person",
};

export function mockTextMessage(
  overrides?: Partial<ChatMessage_TextChatMessage_Fragment>,
): ChatMessage_TextChatMessage_Fragment {
  return {
    __typename: "TextChatMessage",
    id: "msg-1",
    createdDate: new Date().toISOString(),
    user: CHAT_OTHER_USER,
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content: "Hello",
    ...overrides,
  };
}

export const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

/**
 * Inlined so the mock image URLs actually LOAD: a broken image keeps a
 * placeholder box in Chromium/Firefox but collapses to 0x0 in WebKit, which
 * makes `toBeVisible()` on the rendered <img> engine-dependent.
 */
export const PNG_1X1_DATA_URI = `data:image/png;base64,${PNG_1X1_BASE64}`;

export function mockImageResource(overrides?: Record<string, unknown>) {
  return {
    __typename: "ImageResource",
    id: "resource-1",
    filename: "photo.png",
    size: 2048,
    mimeType: "image/png",
    downloadUrl: PNG_1X1_DATA_URI,
    createdDate: new Date().toISOString(),
    width: 400,
    height: 300,
    thumbnailUrl: PNG_1X1_DATA_URI,
    ...overrides,
  };
}

export function mockMediaMessage(overrides?: Record<string, unknown>) {
  return {
    __typename: "MediaChatMessage",
    id: "msg-media-1",
    createdDate: new Date().toISOString(),
    user: CHAT_CURRENT_USER,
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    caption: null,
    resource: mockImageResource(),
    ...overrides,
  };
}

type DirectRoom = Extract<ChatRoomNode, { __typename: "DirectMessageChatRoom" }>;
type GroupRoom = Extract<ChatRoomNode, { __typename: "GroupChatRoom" }>;

export function mockChatRoomListNode(
  overrides?: Partial<DirectRoom> | (Partial<GroupRoom> & Pick<GroupRoom, "__typename" | "name">),
): ChatRoomNode {
  return {
    __typename: "DirectMessageChatRoom",
    id: "room-1",
    isRead: true,
    lastMessageDate: new Date().toISOString(),
    lastMessage: mockTextMessage(),
    members: {
      edges: [{ node: { user: CHAT_CURRENT_USER } }, { node: { user: CHAT_OTHER_USER } }],
    },
    ...overrides,
  };
}

type DirectRoomDetail = Extract<ChatRoom, { __typename: "DirectMessageChatRoom" }>;
type GroupRoomDetail = Extract<ChatRoom, { __typename: "GroupChatRoom" }>;

export function mockChatRoomMember(
  member: Partial<ChatRoomMemberRowFragment> & Pick<ChatRoomMemberRowFragment, "id" | "user">,
): ChatRoomMemberRowFragment {
  return {
    role: "MEMBER",
    joinedDate: new Date().toISOString(),
    canRemove: false,
    canChangeRole: false,
    ...member,
  };
}

export function mockChatRoomDetail(
  overrides?:
    | Partial<DirectRoomDetail>
    | (Partial<GroupRoomDetail> & Pick<GroupRoomDetail, "__typename" | "name">),
): ChatRoom {
  return {
    __typename: "DirectMessageChatRoom",
    id: "room-1",
    canSendMessage: true,
    canAddMember: false,
    canModerateMessages: false,
    canLeave: false,
    members: buildConnection([
      mockChatRoomMember({ id: "member-1", user: CHAT_CURRENT_USER }),
      mockChatRoomMember({ id: "member-2", user: CHAT_OTHER_USER }),
    ]),
    ...overrides,
  };
}

export function mockSendChatMessageResponse(queryString: string) {
  const replyToId = queryString.match(/replyToId\s*:\s*"([^"]*)"/)?.[1];
  const replyTo = replyToId
    ? {
        replyTo: {
          __typename: "TextChatMessage" as const,
          id: replyToId,
          deletedDate: null,
          user: CHAT_OTHER_USER,
          content: "Original message",
        },
      }
    : {};

  const chatMessage = /mediaMessage\s*:/.test(queryString)
    ? mockMediaMessage({
        id: "msg-echo-media",
        caption: queryString.match(/caption\s*:\s*"([^"]*)"/)?.[1] ?? null,
        resource: mockImageResource({
          id: queryString.match(/resourceId\s*:\s*"([^"]*)"/)?.[1] ?? "resource-1",
        }),
        ...replyTo,
      })
    : mockTextMessage({
        id: "msg-echo-text",
        content: queryString.match(/content\s*:\s*"([^"]*)"/)?.[1] ?? "",
        user: CHAT_CURRENT_USER,
        ...replyTo,
      });

  return {
    data: {
      sendChatMessage: {
        __typename: "SendChatMessageResponse",
        chatMessage,
      },
    },
  };
}
