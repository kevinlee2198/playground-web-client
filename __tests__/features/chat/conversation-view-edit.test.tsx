import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/components/chat/actions", () => ({
  deleteMessage: vi.fn(),
  editMessage: vi.fn(),
  markChatRoomRead: vi.fn().mockResolvedValue({ kind: "worked", data: {} }),
  sendMessage: vi.fn(),
}));
vi.mock("@/app/api/read/chat-room/read-chat-room", () => ({ readChatRoom: vi.fn() }));
vi.mock("@/app/api/read/chat-messages/read-chat-messages", () => ({ readChatMessages: vi.fn() }));
vi.mock("@/app/[locale]/upload/actions", () => ({ requestChatMediaUpload: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/chat/conversation-header", () => ({ ConversationHeader: () => null }));
vi.mock("@/components/chat/member-list-panel", () => ({ MemberListPanel: () => null }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

import { readChatMessages } from "@/app/api/read/chat-messages/read-chat-messages";
import { readChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { ConversationView } from "@/components/chat/conversation-view";
import { createUnsentByRoom } from "@/components/chat/unsent";
import { toast } from "@/components/ui/toast";

function answerNewestPage(content: string, createdDate: string) {
  vi.mocked(readChatMessages).mockResolvedValue({
    kind: "loaded",
    data: {
      edges: [
        {
          node: {
            __typename: "TextChatMessage",
            id: content,
            createdDate,
            updatedDate: null,
            deletedDate: null,
            replyTo: null,
            content,
            user: { id: "7", firstName: null, lastName: null, displayName: "Alice" },
          },
        },
      ],
      pageInfo: { hasPreviousPage: false, startCursor: null },
    },
  });
}

function answerRoom(canSendMessage: boolean) {
  vi.mocked(readChatRoom).mockResolvedValue({
    kind: "loaded",
    data: {
      __typename: "DirectMessageChatRoom",
      id: "1",
      canSendMessage,
      canAddMember: false,
      canModerateMessages: false,
      canLeave: false,
      members: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
    },
  });
}

function Conversation() {
  const [unsent] = useState(createUnsentByRoom);
  const [reading, setReading] = useState(0);
  const readAgain = () => setReading((count) => count + 1);
  return (
    <>
      <button onClick={readAgain}>Read again</button>
      <ConversationView
        id="conversation"
        roomId="1"
        currentUserId="7"
        unsent={unsent}
        onBack={vi.fn()}
        onLeft={vi.fn()}
        onGone={vi.fn()}
        onReadAgain={readAgain}
        subscribeToEvents={() => () => {}}
        reading={reading}
        listRead={{ isReading: false, failure: null }}
      />
    </>
  );
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

it.each([
  {
    where: "the message field",
    canSendMessage: true,
    place: () => screen.getByPlaceholderText("Type a message…"),
  },
  {
    where: "the chat, where nothing can be written any more",
    canSendMessage: false,
    place: () => screen.getByRole("region", { name: "Conversation" }),
  },
])(
  "puts the keyboard on $where when the message being edited is not in the newest page any more",
  async ({ canSendMessage, place }) => {
    answerRoom(true);
    answerNewestPage("Hello", "2026-01-01T10:00:00Z");
    renderWithMessages(<Conversation />);
    fireEvent.click(await screen.findByRole("button", { name: "More options" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const edit = screen.getByRole("textbox", { name: "Edit message" });
    act(() => edit.focus());

    answerRoom(canSendMessage);
    answerNewestPage("Many messages later", "2026-01-02T10:00:00Z");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Read again" })));

    expect(edit).not.toBeInTheDocument();
    expect(toast.add).toHaveBeenCalledWith({
      title: "This message changed, so your edit wasn't saved.",
      type: "info",
    });
    expect(place()).toHaveFocus();
  },
);
