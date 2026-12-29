import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { ChatRoomListItem } from "@/components/chat/chat-room-list-item";
import messages from "../../../messages/en.json";
import { WithMessages } from "../../helpers/render-with-messages";

const sam = { id: "2", displayName: "Sam" };

const room: ChatRoomNode = {
  __typename: "GroupChatRoom",
  id: "room1",
  name: "Tuesday runners",
  isRead: true,
  lastMessageDate: "2026-07-04T02:00:00Z",
  members: { edges: [] },
  lastMessage: {
    __typename: "TextChatMessage",
    createdDate: "2026-07-04T02:00:00Z",
    user: sam,
    deletedDate: null,
    content: "See you there",
  },
};

function item(shown: ChatRoomNode, texts = messages) {
  return (
    <WithMessages texts={texts}>
      <ChatRoomListItem
        room={shown}
        isSelected={false}
        currentUserId="1"
        onClick={vi.fn()}
        hasUnread={false}
      />
    </WithMessages>
  );
}

const page = item(room);

let root: Root | undefined;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });
});

afterEach(() => {
  cleanup();
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("leaves the last message's time to the browser, which prints the reader's day", async () => {
  vi.stubEnv("TZ", "UTC");
  const serverHtml = renderToString(page);
  expect(serverHtml).toContain("See you there");
  expect(serverHtml).not.toContain("Jul");

  vi.stubEnv("TZ", "America/New_York");
  const container = document.createElement("div");
  container.innerHTML = serverHtml;
  document.body.append(container);
  const reported = vi.fn();
  vi.spyOn(console, "error").mockImplementation(reported);
  await act(async () => {
    root = hydrateRoot(container, page, { onRecoverableError: reported });
  });

  expect(screen.getByText("Jul 3")).toBeInTheDocument();
  expect(reported).not.toHaveBeenCalled();
});

const { createdDate } = room.lastMessage!;
const samWrote = room.lastMessage!;
const iWrote: ChatRoomNode["lastMessage"] = {
  __typename: "TextChatMessage",
  createdDate,
  user: { id: "1", displayName: "Me" },
  deletedDate: null,
  content: "On my way",
};
const samJoined: ChatRoomNode["lastMessage"] = {
  __typename: "MemberJoinedChatMessage",
  createdDate,
  member: { displayName: "Sam" },
};
const fileIsMissing: ChatRoomNode["lastMessage"] = {
  __typename: "MediaChatMessage",
  createdDate,
  user: sam,
  deletedDate: null,
  resource: null,
};
const direct: ChatRoomNode = {
  __typename: "DirectMessageChatRoom",
  id: "room2",
  isRead: true,
  lastMessageDate: createdDate,
  members: { edges: [{ node: { user: sam } }] },
  lastMessage: null,
};

it("takes the name of a chat without another person from the messages", () => {
  const texts = structuredClone(messages);
  Object.assign(texts.chat, { unnamedRoom: "[chat]" });

  render(item({ ...direct, members: { edges: [] } }, texts));

  expect(screen.getByRole("heading", { name: "[chat]" })).toBeInTheDocument();
});

it.each([
  ["names who wrote a group's last line", { ...room, lastMessage: samWrote }, "Sam: See you there"],
  ["does not name the person themselves", { ...room, lastMessage: iWrote }, "On my way"],
  ["names nobody in a chat of two", { ...direct, lastMessage: samWrote }, "See you there"],
  ["names somebody who joined once", { ...room, lastMessage: samJoined }, "Sam joined the chat"],
  [
    "says that a photo's file is missing",
    { ...direct, lastMessage: fileIsMissing },
    "This file is no longer available.",
  ],
  [
    "says of a deleted photo that it was deleted",
    { ...direct, lastMessage: { ...fileIsMissing, deletedDate: createdDate } },
    "This message was deleted",
  ],
])("%s", (_name, shown, line) => {
  render(item(shown));

  expect(screen.getByText(line, { exact: true })).toBeInTheDocument();
});
