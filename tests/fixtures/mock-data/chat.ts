import { http, HttpResponse } from "msw";
import { OTHER_USER_ID, TEST_BACKEND_USER_ID } from "../test-ids";
import { mockMeResponse } from "./me";
import { buildConnection, emptyConnection } from "./connection";

function getOperationField(queryString: string): string | null {
  const match = queryString.match(
    /(?:query|mutation)?\s*(?:\w+\s*)?\{[\s]*(\w+)/,
  );
  return match?.[1] ?? null;
}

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

export function mockTextMessage(overrides?: Record<string, unknown>) {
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
const PNG_1X1_DATA_URI = `data:image/png;base64,${PNG_1X1_BASE64}`;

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

export function mockChatRoomListNode(overrides?: Record<string, unknown>) {
  return {
    __typename: "DirectMessageChatRoom",
    id: "room-1",
    createdDate: new Date().toISOString(),
    members: {
      edges: [{ node: { user: CHAT_CURRENT_USER } }, { node: { user: CHAT_OTHER_USER } }],
    },
    chatMessages: {
      edges: [{ node: mockTextMessage() }],
    },
    ...overrides,
  };
}

export function mockChatRoomsResponse(rooms?: Record<string, unknown>[]) {
  return {
    data: {
      chatRooms: buildConnection(rooms ?? [mockChatRoomListNode()]),
    },
  };
}

export function mockEmptyChatRoomsResponse() {
  return { data: { chatRooms: emptyConnection() } };
}

export function mockChatRoomDetail(overrides?: Record<string, unknown>) {
  return {
    __typename: "DirectMessageChatRoom",
    id: "room-1",
    createdDate: new Date().toISOString(),
    viewerCan: {
      sendMessage: true,
      addMember: false,
      removeMember: false,
      rename: false,
      leave: false,
      updateMemberRole: false,
    },
    members: {
      edges: [
        {
          cursor: "member-1",
          node: {
            id: "member-1",
            user: CHAT_CURRENT_USER,
            role: "MEMBER",
            joinedDate: new Date().toISOString(),
          },
        },
        {
          cursor: "member-2",
          node: {
            id: "member-2",
            user: CHAT_OTHER_USER,
            role: "MEMBER",
            joinedDate: new Date().toISOString(),
          },
        },
      ],
      pageInfo: { hasNextPage: false, endCursor: null },
    },
    chatMessages: {
      edges: [],
      pageInfo: { hasPreviousPage: false, startCursor: null },
    },
    ...overrides,
  };
}

export function mockRequestUploadResponse(overrides?: Record<string, unknown>) {
  return {
    data: {
      requestUpload: {
        __typename: "RequestUploadResponse",
        uploadUrl: "/test-s3-put",
        resourceId: "resource-uploaded-1",
        uploadHeaders: [
          { name: "content-type", value: "image/webp" },
          { name: "if-none-match", value: "*" },
        ],
        ...overrides,
      },
    },
  };
}

export function mockSendChatMessageResponse(queryString: string) {
  const replyToId = queryString.match(/replyToId\s*:\s*"([^"]*)"/)?.[1];
  const replyTo = replyToId
    ? {
        replyTo: {
          __typename: "TextChatMessage",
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

interface ChatConversationHandlerOptions {
  roomListEntry: Record<string, unknown>;
  room: Record<string, unknown>;
  olderMessages?: { cursor: string; chatMessages: Record<string, unknown> };
  requestUpload?: Record<string, unknown>;
  sendChatMessage?: Record<string, unknown>;
}

export function mockChatConversationHandler({
  roomListEntry,
  room,
  olderMessages,
  requestUpload,
  sendChatMessage,
}: ChatConversationHandlerOptions) {
  return http.post("*/graphql", async ({ request }) => {
    const body = (await request.json()) as { query: string };
    const field = getOperationField(body.query);

    if (field === "me") {
      return HttpResponse.json(mockMeResponse());
    }
    if (field === "chatRooms") {
      return HttpResponse.json(mockChatRoomsResponse([roomListEntry]));
    }
    if (field === "chatRoom") {
      if (
        olderMessages &&
        body.query.includes(`before: "${olderMessages.cursor}"`)
      ) {
        return HttpResponse.json({
          data: { chatRoom: { ...room, chatMessages: olderMessages.chatMessages } },
        });
      }
      return HttpResponse.json({ data: { chatRoom: room } });
    }
    if (field === "requestUpload") {
      return HttpResponse.json(requestUpload ?? mockRequestUploadResponse());
    }
    if (field === "sendChatMessage") {
      return HttpResponse.json(
        sendChatMessage ?? mockSendChatMessageResponse(body.query),
      );
    }

    return HttpResponse.json({ data: {} });
  });
}
