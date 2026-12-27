import { readFileSync } from "node:fs";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { documentOf, fieldsOf } from "../helpers/schema-contract";

const { authMutate, subscribe } = vi.hoisted(() => ({
  authMutate: vi.fn(async (_mutation: Record<string, unknown>) => ({ data: null, errors: [{ message: "Not answered" }] })),
  subscribe: vi.fn((_payload: { query: string }) => () => {}),
}));

vi.mock("@/lib/graphql-request", () => ({ authQuery: vi.fn(), authMutate }));
vi.mock("@/lib/graphql/ws-client", () => ({
  isConnected: () => false,
  getGraphQLWsClient: () => ({ subscribe, on: () => () => {} }),
}));

import * as chat from "@/app/[locale]/chat/actions";
import { useChatSubscription } from "@/hooks/use-chat-subscription";

const fragments = ["chat-room-list-item", "message-list", "message-bubble", "member-list-panel"]
  .map((name) => readFileSync(`src/components/chat/${name}.graphql`, "utf8"))
  .join("\n");

async function mutated(send: () => Promise<unknown>) {
  await send();
  return documentOf("mutation", authMutate.mock.lastCall![0]);
}

async function live() {
  renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn() }));
  return subscribe.mock.lastCall![0].query;
}

it.each<[string, () => Promise<string>, string, string]>([
  ["a new direct chat", () => mutated(() => chat.createDirectMessage("1")), ".createDirectMessage<CreateDirectMessageResponse>.chatRoom", "ChatRoomEntry"],
  ["a new group chat", () => mutated(() => chat.createGroupChat("Friends", ["1"])), ".createGroupChat<CreateGroupChatResponse>.chatRoom", "ChatRoomEntry"],
  ["the last message of a new direct chat", () => mutated(() => chat.createDirectMessage("1")), ".createDirectMessage<CreateDirectMessageResponse>.chatRoom<DirectMessageChatRoom>.chatMessages.edges.node", "ChatMessagePreview"],
  ["the last message of a new group chat", () => mutated(() => chat.createGroupChat("Friends", ["1"])), ".createGroupChat<CreateGroupChatResponse>.chatRoom<GroupChatRoom>.chatMessages.edges.node", "ChatMessagePreview"],
  ["a live message", live, ".chatEvents<ChatMessageSentEvent>.chatRoom", "ChatRoomEntry"],
  ["a live message", live, ".chatEvents<ChatMessageSentEvent>.chatMessage", "ChatMessage"],
  ["a live edit", live, ".chatEvents<ChatMessageUpdatedEvent>.chatMessage", "ChatMessage"],
  ["a live deletion", live, ".chatEvents<ChatMessageDeletedEvent>.chatMessage", "ChatMessage"],
  ["a live new member", live, ".chatEvents<ChatRoomMemberAddedEvent>.member", "ChatRoomMember"],
  ["a sent message", () => mutated(() => chat.sendMessage("1", "Hello")), ".sendChatMessage<SendChatMessageResponse>.chatMessage", "ChatMessage"],
  ["a sent photo", () => mutated(() => chat.sendMediaMessage("1", "2")), ".sendChatMessage<SendChatMessageResponse>.chatMessage", "ChatMessage"],
  ["an added member", () => mutated(() => chat.addMember("1", "2")), ".addChatRoomMember<AddChatRoomMemberResponse>.member", "ChatRoomMember"],
])("%s asks for every field of its fragment", async (_name, sent, path, fragment) => {
  const asked = fieldsOf(await sent());

  const missing = fieldsOf(fragments, fragment).filter((field) => !asked.includes(path + field));

  expect(missing).toEqual([]);
});
