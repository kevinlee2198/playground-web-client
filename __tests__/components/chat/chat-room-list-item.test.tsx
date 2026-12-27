import { act, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { ChatRoomListItem } from "@/components/chat/chat-room-list-item";
import { WithMessages } from "../../helpers/render-with-messages";

const room: ChatRoomNode = {
  __typename: "GroupChatRoom",
  id: "room1",
  name: "Tuesday runners",
  lastModifiedDate: "2026-07-04T02:00:00Z",
  members: { edges: [] },
  chatMessages: {
    edges: [
      {
        node: {
          __typename: "TextChatMessage",
          createdDate: "2026-07-04T02:00:00Z",
          deletedDate: null,
          content: "See you there",
        },
      },
    ],
  },
};

const page = (
  <WithMessages>
    <ChatRoomListItem
      room={room}
      isSelected={false}
      currentUserId="1"
      onClick={vi.fn()}
      hasUnread={false}
    />
  </WithMessages>
);

let root: Root | undefined;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });
});

afterEach(() => {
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
