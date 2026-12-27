import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { documentOf, fieldsOf } from "../helpers/schema-contract";

const { authMutate } = vi.hoisted(() => ({
  authMutate: vi.fn(async (_mutation: Record<string, unknown>) => ({ data: null, errors: [{ message: "Not answered" }] })),
}));

vi.mock("@/lib/graphql-request", () => ({ authMutate }));

import * as chat from "@/app/[locale]/chat/actions";

const fragments = ["chat-room-list-item", "message-list", "message-bubble", "member-list-panel"]
  .map((name) => readFileSync(`src/components/chat/${name}.graphql`, "utf8"))
  .join("\n");

async function mutated(send: () => Promise<unknown>) {
  await send();
  return documentOf("mutation", authMutate.mock.lastCall![0]);
}

it.each<[string, () => Promise<string>, string, string]>([
  ["a new direct chat", () => mutated(() => chat.createDirectMessage("1")), ".createDirectMessage<CreateDirectMessageResponse>.chatRoom", "ChatRoomEntry"],
  ["a new group chat", () => mutated(() => chat.createGroupChat("Friends", ["1"])), ".createGroupChat<CreateGroupChatResponse>.chatRoom", "ChatRoomEntry"],
  ["the last message of a new direct chat", () => mutated(() => chat.createDirectMessage("1")), ".createDirectMessage<CreateDirectMessageResponse>.chatRoom<DirectMessageChatRoom>.chatMessages.edges.node", "ChatMessagePreview"],
  ["the last message of a new group chat", () => mutated(() => chat.createGroupChat("Friends", ["1"])), ".createGroupChat<CreateGroupChatResponse>.chatRoom<GroupChatRoom>.chatMessages.edges.node", "ChatMessagePreview"],
  ["a sent message", () => mutated(() => chat.sendMessage("1", "Hello")), ".sendChatMessage<SendChatMessageResponse>.chatMessage", "ChatMessage"],
  ["a sent photo", () => mutated(() => chat.sendMediaMessage("1", "2")), ".sendChatMessage<SendChatMessageResponse>.chatMessage", "ChatMessage"],
  ["an added member", () => mutated(() => chat.addMember("1", "2")), ".addChatRoomMember<AddChatRoomMemberResponse>.member", "ChatRoomMember"],
])("%s asks for every field of its fragment", async (_name, sent, path, fragment) => {
  const asked = fieldsOf(await sent());

  const missing = fieldsOf(fragments, fragment).filter((field) => !asked.includes(path + field));

  expect(missing).toEqual([]);
});
