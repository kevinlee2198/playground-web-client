import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockChatRoomDetail, mockTextMessage } from "../../../tests/fixtures/mock-data/chat";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/chat/actions", () => ({
  deleteMessage: vi.fn(),
  editMessage: vi.fn(),
  markChatRoomRead: vi.fn().mockResolvedValue({ kind: "worked", data: {} }),
  sendMessage: vi.fn(),
}));
vi.mock("@/features/chat/reads/read-chat-room", () => ({ readChatRoom: vi.fn() }));
vi.mock("@/features/chat/reads/read-chat-messages", () => ({ readChatMessages: vi.fn() }));
vi.mock("@/features/report/actions", () => ({ report: vi.fn() }));
vi.mock("@/features/people/actions", () => ({ blockUser: vi.fn() }));
vi.mock("@/lib/upload/actions", () => ({ requestChatMediaUpload: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/features/chat/conversation-header", () => ({ ConversationHeader: () => null }));
vi.mock("@/features/chat/member-list-panel", () => ({ MemberListPanel: () => null }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));

import { toast } from "@/components/ui/toast";
import { ConversationView } from "@/features/chat/conversation-view";
import { readChatMessages } from "@/features/chat/reads/read-chat-messages";
import { type ChatRoom, readChatRoom } from "@/features/chat/reads/read-chat-room";
import { createUnsentByRoom } from "@/features/chat/unsent";
import { blockUser } from "@/features/people/actions";
import { report } from "@/features/report/actions";

const MAY_GUESS = /If we remove it, they may guess\./;

const onReadAgain = vi.fn();

async function openReport(room: ChatRoom) {
  vi.mocked(readChatRoom).mockResolvedValue({ kind: "loaded", data: room });
  vi.mocked(readChatMessages).mockResolvedValue({
    kind: "loaded",
    data: {
      edges: [{ node: mockTextMessage({ id: "m1" }) }],
      pageInfo: { hasPreviousPage: false, startCursor: null },
    },
  });
  renderWithMessages(
    <ConversationView
      id="conversation"
      roomId={room.id}
      currentUserId="me"
      unsent={createUnsentByRoom()}
      onBack={vi.fn()}
      onLeft={vi.fn()}
      onGone={vi.fn()}
      onReadAgain={onReadAgain}
      subscribeToEvents={() => () => {}}
      reading={0}
      listRead={{ isReading: false, failure: null }}
    />,
  );
  fireEvent.click(await screen.findByRole("button", { name: "More options" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Report" }));
  return screen.findByRole("dialog", { name: "Report this message" });
}

async function send() {
  fireEvent.click(screen.getByRole("radio", { name: "An intimate picture" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));
}

beforeEach(() => {
  vi.clearAllMocks();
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

describe("reporting a message", () => {
  it("says only in a chat of two that they may guess", async () => {
    expect(await openReport(mockChatRoomDetail())).toHaveAccessibleDescription(MAY_GUESS);
  });

  it("does not say so in a group", async () => {
    const group = mockChatRoomDetail({ __typename: "GroupChatRoom", name: "Tuesdays" });

    expect(await openReport(group)).not.toHaveAccessibleDescription(MAY_GUESS);
  });

  it("offers to block who wrote it, says that it worked, and reads the chat again", async () => {
    vi.mocked(report).mockResolvedValue({ kind: "worked", data: { __typename: "ReportResponse" } });
    vi.mocked(blockUser).mockResolvedValue({
      kind: "worked",
      data: { __typename: "BlockUserResponse" },
    });
    await openReport(mockChatRoomDetail());

    await send();
    expect(report).toHaveBeenCalledExactlyOnceWith(
      "me",
      expect.objectContaining({ subject: { chatMessageId: "m1" } }),
    );
    expect(onReadAgain).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Block Other Person" })),
    );

    expect(blockUser).toHaveBeenCalledExactlyOnceWith("me", mockTextMessage().user.id);
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "You blocked Other Person.",
      type: "success",
    });
    expect(onReadAgain).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("reads the chat again when the message is gone", async () => {
    vi.mocked(report).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    await openReport(mockChatRoomDetail());

    await send();

    expect(onReadAgain).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
