import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/app/[locale]/chat/actions", () => ({
  deleteMessage: vi.fn(),
  sendMediaMessage: vi.fn(),
  sendMessage: vi.fn(),
  updateMessage: vi.fn(),
}));
vi.mock("@/components/chat/conversation-reads", () => ({
  readChatRoom: vi.fn(),
  readMessages: vi.fn(),
}));
vi.mock("@/app/[locale]/upload/actions", () => ({ requestChatMediaUpload: vi.fn() }));
vi.mock("@/lib/s3-upload", () => ({ uploadToS3: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/chat/conversation-header", () => ({ ConversationHeader: () => null }));
vi.mock("@/components/chat/member-list-panel", () => ({ MemberListPanel: () => null }));
vi.mock("@/components/chat/message-list", () => ({ MessageList: () => null }));
vi.mock("@/components/chat/message-input", () => ({
  MessageInput: ({ onSendMedia }: { onSendMedia: (file: File) => Promise<void> }) => (
    <button
      type="button"
      onClick={() =>
        onSendMedia(new File(["x"], "photo.jpg", { type: "image/jpeg" })).catch(() => {})
      }
    >
      Send photo
    </button>
  ),
}));

import { sendMediaMessage } from "@/app/[locale]/chat/actions";
import { requestChatMediaUpload } from "@/app/[locale]/upload/actions";
import { readChatRoom, readMessages } from "@/components/chat/conversation-reads";
import { ConversationView } from "@/components/chat/conversation-view";
import { toast } from "@/components/ui/toast";
import type { UploadRejectionReason } from "@/graphql/enums.generated";
import { uploadToS3 } from "@/lib/s3-upload";

const pageInfo = {
  hasPreviousPage: false,
  hasNextPage: false,
  startCursor: null,
  endCursor: null,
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

async function sendPhoto() {
  renderWithMessages(
    <ConversationView
      roomId="1"
      currentUser={{ id: "7", firstName: null, lastName: null, displayName: "Ada" }}
      onBack={vi.fn()}
      onLastMessageUpdate={vi.fn()}
      subscribeToEvents={() => () => {}}
      reconnectCounter={0}
    />,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Send photo" }));
  await waitFor(() => expect(toast.add).toHaveBeenCalled());
}

describe("ConversationView refused media", () => {
  beforeEach(() => {
    vi.mocked(toast.add).mockClear();
    vi.mocked(readChatRoom).mockResolvedValue({
      __typename: "DirectMessageChatRoom",
      id: "1",
      createdDate: "2026-01-01T00:00:00Z",
      lastModifiedDate: null,
      viewerCan: {
        sendMessage: true,
        addMember: false,
        removeMember: false,
        rename: false,
        leave: false,
        updateMemberRole: false,
      },
      members: { edges: [], pageInfo },
    });
    vi.mocked(readMessages).mockResolvedValue({ edges: [], pageInfo });
    vi.mocked(requestChatMediaUpload).mockResolvedValue({
      success: true,
      uploadUrl: "https://s3.example.com/put",
      resourceId: "res-1",
      uploadHeaders: [],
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

  it.each([
    [{ code: "UNSUPPORTED_FILE_TYPE" }, "Please select an image or video file"],
    [{ code: "FILE_TOO_LARGE" }, "File must be less than 10 MB"],
    [
      { errorType: "RateLimitedError", retryAfterSeconds: 30 },
      "Too many uploads. Try again in 30s.",
    ],
    [
      { errorType: "UploadNotPermittedError", isAuthorizationError: true },
      "You can't send files here.",
    ],
    [{ code: "TARGET_READ_ONLY" }, "This conversation is read-only."],
    [{ errorType: "UploadTargetNotFoundError" }, "This conversation is no longer available."],
  ])("shows the text of the reason the server refused the upload for: %o", async (failure, title) => {
    vi.mocked(requestChatMediaUpload).mockResolvedValue({
      success: false,
      errorType: "InvalidInputError",
      message: "raw server wording",
      code: null,
      isAuthorizationError: false,
      retryAfterSeconds: null,
      ...failure,
    });
    await sendPhoto();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title, type: "error" });
  });
});
