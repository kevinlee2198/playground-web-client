import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  deleteMessage,
  editMessage,
  markChatRoomRead,
  sendMessage,
} from "@/components/chat/actions";
import {
  DeleteChatMessageDocument,
  ReadChatRoomDocument,
  SendChatMessageDocument,
  UpdateChatMessageDocument,
} from "@/components/chat/actions.generated";
import type { ChatMessageFragment } from "@/components/chat/message-list.generated";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

const chatMessage: ChatMessageFragment = {
  __typename: "TextChatMessage",
  id: "2",
  createdDate: "2026-01-01T00:00:00Z",
  updatedDate: null,
  deletedDate: null,
  replyTo: null,
  content: "Hello",
  user: { id: "7", firstName: null, lastName: null, displayName: "Alice" },
};

const textMessage = { chatRoomId: "1", content: "Hello", requestId: "request-1" };

describeChange("sendMessage", {
  call: (owner) => sendMessage(owner, { textMessage }),
  document: SendChatMessageDocument,
  answer: { sendChatMessage: { __typename: "SendChatMessageResponse", chatMessage } },
  input: { textMessage },
  refreshes: false,
  checksInput: true,
});

describeChange("editMessage", {
  call: (owner) => editMessage(owner, "2", "Hello"),
  document: UpdateChatMessageDocument,
  answer: { updateChatMessage: { __typename: "UpdateChatMessageResponse", chatMessage } },
  input: { textMessage: { id: "2", content: "Hello" } },
  refreshes: false,
});

describeChange("deleteMessage", {
  call: (owner) => deleteMessage(owner, "2"),
  document: DeleteChatMessageDocument,
  answer: { deleteChatMessage: { __typename: "DeleteChatMessageResponse" } },
  input: { id: "2" },
  refreshes: false,
});

describeChange("markChatRoomRead", {
  call: (owner) => markChatRoomRead(owner, { chatRoomId: "1", messageId: "2" }),
  document: ReadChatRoomDocument,
  answer: { readChatRoom: { __typename: "ReadChatRoomResponse" } },
  input: { chatRoomId: "1", messageId: "2" },
  refreshes: false,
});
