import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/app/[locale]/chat/actions", () => ({
  deleteMessage: vi.fn(),
  sendMediaMessage: vi.fn(),
  sendMessage: vi.fn(),
  updateMessage: vi.fn(),
}));
vi.mock("@/app/api/read/chat-room/read-chat-room", () => ({ readChatRoom: vi.fn() }));
vi.mock("@/app/api/read/chat-messages/read-chat-messages", () => ({ readChatMessages: vi.fn() }));
vi.mock("@/app/[locale]/upload/actions", () => ({ requestChatMediaUpload: vi.fn() }));
vi.mock("@/lib/s3-upload", () => ({ uploadToS3: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/chat/conversation-header", () => ({ ConversationHeader: () => null }));
vi.mock("@/components/chat/member-list-panel", () => ({ MemberListPanel: () => null }));
vi.mock("@/components/chat/message-list", () => ({ MessageList: () => null }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

import { sendMediaMessage } from "@/app/[locale]/chat/actions";
import { requestChatMediaUpload } from "@/app/[locale]/upload/actions";
import { readChatMessages } from "@/app/api/read/chat-messages/read-chat-messages";
import { type ChatRoom, readChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { ConversationView } from "@/components/chat/conversation-view";
import { toast } from "@/components/ui/toast";
import type { UploadRejectionReason } from "@/graphql/enums.generated";
import { uploadToS3 } from "@/lib/s3-upload";

type Requested = Awaited<ReturnType<typeof requestChatMediaUpload>>;

const room: ChatRoom = {
  __typename: "DirectMessageChatRoom",
  id: "1",
  viewerCan: {
    sendMessage: true,
    addMember: false,
    removeMember: false,
    leave: false,
    updateMemberRole: false,
  },
  members: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
};

async function sendRejectedPhoto(rejection: {
  rejectionReason: UploadRejectionReason;
  message?: string;
}) {
  vi.mocked(sendMediaMessage).mockResolvedValue({
    success: false,
    errorType: "UploadRejectedError",
    ...rejection,
  });
  await sendPhoto();
}

async function pressSend() {
  const { container } = renderWithMessages(
    <ConversationView
      id="conversation"
      roomId="1"
      currentUserId="7"
      onBack={vi.fn()}
      onLeft={vi.fn()}
      onLastMessageUpdate={vi.fn()}
      subscribeToEvents={() => () => {}}
      reconnectCounter={0}
    />,
  );
  const caption = await screen.findByPlaceholderText("Type a message…");
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["x"], "photo.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.change(caption, { target: { value: "Keep this caption" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  return caption;
}

async function sendPhoto() {
  const caption = await pressSend();
  await waitFor(() => expect(caption).toBeEnabled());
  return caption;
}

describe("ConversationView refused media", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
    vi.mocked(readChatRoom).mockResolvedValue({ kind: "loaded", data: room });
    vi.mocked(readChatMessages).mockResolvedValue({
      kind: "loaded",
      data: { edges: [], pageInfo: { hasPreviousPage: false, startCursor: null } },
    });
    vi.mocked(requestChatMediaUpload).mockResolvedValue({
      kind: "worked",
      data: {
        __typename: "RequestUploadResponse",
        uploadUrl: "https://s3.example.com/put",
        resourceId: "res-1",
        uploadHeaders: [],
      },
    });
    vi.mocked(uploadToS3).mockResolvedValue({ success: true });
  });

  it("shows the text of a known reason", async () => {
    await sendRejectedPhoto({ rejectionReason: "CONTENT_MISMATCH", message: "raw server wording" });

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "This file isn't a valid image or video.",
      type: "error",
    });
  });

  it.each([
    { message: "raw server wording", title: "raw server wording" },
    { message: undefined, title: "Failed to send message" },
  ])("shows the general failure for a reason it does not know: $title", async ({ message, title }) => {
    await sendRejectedPhoto({ rejectionReason: "VIRUS_FOUND" as UploadRejectionReason, message });

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title, type: "error" });
  });

  it.each<{ name: string; answer: Requested; title: string }>([
    {
      name: "the upload is refused",
      answer: { kind: "refused", error: { __typename: "RefusedError", reference: "reference-1" } },
      title: "That's no longer possible. This page now shows the latest.",
    },
    {
      name: "the file can't be used",
      answer: { kind: "refused", error: { __typename: "InputError", reference: "reference-1" } },
      title: "This file can't be used. Choose another one.",
    },
  ])("keeps the caption when $name", async ({ answer, title }) => {
    vi.mocked(requestChatMediaUpload).mockResolvedValue(answer);

    const caption = await sendPhoto();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title, type: "error" });
    expect(requestChatMediaUpload).toHaveBeenCalledExactlyOnceWith(
      "alice",
      { filename: "photo.jpg", mimeType: "image/jpeg", size: 1 },
      "1",
    );
    expect(caption).toHaveValue("Keep this caption");
    expect(screen.getByRole("button", { name: "Remove attachment" })).toBeInTheDocument();
    expect(uploadToS3).not.toHaveBeenCalled();
  });

  it("shows that nothing can be sent any more after a refused upload", async () => {
    vi.mocked(readChatRoom)
      .mockResolvedValueOnce({ kind: "loaded", data: room })
      .mockResolvedValue({
        kind: "loaded",
        data: { ...room, viewerCan: { ...room.viewerCan, sendMessage: false } },
      });
    vi.mocked(requestChatMediaUpload).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });

    await pressSend();

    expect(
      await screen.findByText("You can no longer send messages to this person"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
  });

  it("can write again before the room has been read again after a refused upload", async () => {
    vi.mocked(readChatRoom)
      .mockResolvedValueOnce({ kind: "loaded", data: room })
      .mockReturnValueOnce(new Promise(() => {}));
    vi.mocked(requestChatMediaUpload).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });

    const caption = await sendPhoto();

    expect(readChatRoom).toHaveBeenCalledTimes(2);
    expect(caption).toBeEnabled();
  });

  it("keeps the caption when no answer comes", async () => {
    vi.mocked(requestChatMediaUpload).mockRejectedValue(new Error("offline"));

    const caption = await sendPhoto();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "Something went wrong. Try again.",
      type: "error",
    });
    expect(caption).toHaveValue("Keep this caption");
  });

  it("keeps the caption and says nothing when a different person is signed in", async () => {
    vi.mocked(requestChatMediaUpload).mockResolvedValue({ kind: "differentPerson" });

    const caption = await sendPhoto();

    expect(requestChatMediaUpload).toHaveBeenCalledOnce();
    expect(toast.add).not.toHaveBeenCalled();
    expect(caption).toHaveValue("Keep this caption");
    expect(uploadToS3).not.toHaveBeenCalled();
  });
});
