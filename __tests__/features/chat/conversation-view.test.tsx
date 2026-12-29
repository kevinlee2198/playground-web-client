import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/components/chat/actions", () => ({
  deleteMessage: vi.fn(),
  editMessage: vi.fn(),
  markChatRoomRead: vi.fn(),
  sendMessage: vi.fn(),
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

import { requestChatMediaUpload } from "@/app/[locale]/upload/actions";
import { readChatMessages } from "@/app/api/read/chat-messages/read-chat-messages";
import { type ChatRoom, readChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { markChatRoomRead, sendMessage } from "@/components/chat/actions";
import { ConversationView } from "@/components/chat/conversation-view";
import type { ChatMessageFragment } from "@/components/chat/message-list.generated";
import { createUnsentByRoom } from "@/components/chat/unsent";
import { StatusLine } from "@/components/playground/status-line";
import { toast } from "@/components/ui/toast";
import type { ChatRoomEvent } from "@/hooks/use-chat-events";
import { uploadToS3 } from "@/lib/s3-upload";

type Sent = Awaited<ReturnType<typeof sendMessage>>;

function workedWith(chatMessage: ChatMessageFragment): Sent {
  return { kind: "worked", data: { __typename: "SendChatMessageResponse", chatMessage } };
}

const refused = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
} as const;

const unusableFile = {
  kind: "refused",
  error: { __typename: "InputError", reference: "reference-1" },
} as const;

const room: ChatRoom = {
  __typename: "DirectMessageChatRoom",
  id: "1",
  canSendMessage: true,
  canAddMember: false,
  canModerateMessages: false,
  canLeave: false,
  members: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
};

let readAgain: () => void;

function Conversation({ subscribeToEvents = () => () => {} }: {
  subscribeToEvents?: (listener: (event: ChatRoomEvent) => void) => () => void;
}) {
  const [unsent] = useState(createUnsentByRoom);
  const [reading, setReading] = useState(0);
  const startReading = () => setReading((count) => count + 1);
  useEffect(() => {
    readAgain = startReading;
  });
  return (
    <ConversationView
      id="conversation"
      roomId="1"
      currentUserId="7"
      unsent={unsent}
      onBack={vi.fn()}
      onLeft={vi.fn()}
      onGone={vi.fn()}
      onReadAgain={startReading}
      subscribeToEvents={subscribeToEvents}
      reading={reading}
      listRead={{ isReading: false, failure: null }}
    />
  );
}

async function pressSend() {
  const { container } = renderWithMessages(<Conversation />);
  const caption = await screen.findByPlaceholderText("Type a message…");
  await act(async () => {});
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["x"], "photo.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.change(caption, { target: { value: "Keep this caption" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  return caption;
}

function acceptPhotos() {
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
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
}

async function sendPhoto() {
  const caption = await pressSend();
  await waitFor(() => expect(caption).toBeEnabled());
  return caption;
}

describe("ConversationView refused media", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    acceptPhotos();
    vi.mocked(readChatRoom).mockResolvedValue({ kind: "loaded", data: room });
    vi.mocked(readChatMessages).mockResolvedValue({
      kind: "loaded",
      data: { edges: [], pageInfo: { hasPreviousPage: false, startCursor: null } },
    });
  });

  it("sends the photo with its caption", async () => {
    vi.mocked(sendMessage).mockResolvedValue(unusableFile);

    await sendPhoto();

    expect(sendMessage).toHaveBeenCalledExactlyOnceWith("alice", {
      mediaMessage: {
        chatRoomId: "1",
        resourceId: "res-1",
        caption: "Keep this caption",
        requestId: expect.any(String),
      },
    });
  });

  it("tells a screen reader that a message is being sent", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    const answer = Promise.withResolvers<Sent>();
    vi.mocked(sendMessage).mockReturnValue(answer.promise);
    renderWithMessages(<StatusLine />);

    await pressSend();
    act(() => vi.advanceTimersByTime(300));
    expect(screen.getByText("Sending…")).toBeInTheDocument();

    await act(async () => answer.resolve(unusableFile));
    expect(screen.queryByText("Sending…")).not.toBeInTheDocument();
  });

  it("keeps the photo and its caption when the server finds that the file can't be used", async () => {
    vi.mocked(sendMessage).mockResolvedValue(unusableFile);

    const caption = await sendPhoto();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "This file can't be used. Choose another one.",
      type: "error",
    });
    expect(caption).toHaveValue("Keep this caption");
    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(readChatRoom).toHaveBeenCalledOnce();
  });

  it.each([
    {
      name: "the upload is refused",
      answer: refused,
      title: "That's no longer possible. This page now shows the latest.",
    },
    {
      name: "the file can't be used",
      answer: unusableFile,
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

  it.each([
    { what: "the upload", refuse: () => vi.mocked(requestChatMediaUpload).mockResolvedValue(refused) },
    { what: "the message", refuse: () => vi.mocked(sendMessage).mockResolvedValue(refused) },
  ])("shows that nothing can be sent any more, and what was not sent, when $what is refused", async ({ refuse }) => {
    vi.mocked(readChatRoom)
      .mockResolvedValueOnce({ kind: "loaded", data: room })
      .mockResolvedValue({
        kind: "loaded",
        data: { ...room, canSendMessage: false },
      });
    refuse();

    await pressSend();

    expect(
      await screen.findByText("You can no longer send messages to this person"),
    ).toBeInTheDocument();
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
    const notSent = screen.getByRole("textbox", { name: "Unsent message" });
    expect(notSent).toHaveValue("Keep this caption");
    expect(notSent).toBeEnabled();
    expect(notSent).toHaveAttribute("readonly");
    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
  });

  it("can write again before the room has been read again after a refused upload", async () => {
    vi.mocked(readChatRoom)
      .mockResolvedValueOnce({ kind: "loaded", data: room })
      .mockReturnValueOnce(new Promise(() => {}));
    vi.mocked(requestChatMediaUpload).mockResolvedValue(refused);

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

  it("holds neither the photo nor its caption once they were sent", async () => {
    vi.mocked(sendMessage).mockResolvedValue(
      workedWith({
        __typename: "MediaChatMessage",
        id: "1",
        createdDate: "2026-07-04T02:00:00Z",
        user: { id: "7", firstName: null, lastName: null, displayName: "Me" },
        updatedDate: null,
        deletedDate: null,
        replyTo: null,
        caption: "Keep this caption",
        resource: null,
      }),
    );

    const caption = await sendPhoto();

    expect(caption).toHaveValue("");
    expect(screen.queryByText("photo.jpg")).not.toBeInTheDocument();
  });
});

describe("ConversationView marking as read", () => {
  const hello = text("1", 1);
  const missed = text("5", 5);
  const mine = text("6", 6);

  let emit: (event: ChatRoomEvent) => void;

  function listen(listener: typeof emit) {
    emit = listener;
    return () => {};
  }

  function text(id: string, minute: number): ChatMessageFragment {
    return {
      __typename: "TextChatMessage",
      id,
      createdDate: `2026-01-01T10:0${minute}:00Z`,
      updatedDate: null,
      deletedDate: null,
      replyTo: null,
      content: `message ${id}`,
      user: { id: "7", firstName: null, lastName: null, displayName: "Alice" },
    };
  }

  function joined(id: string, minute: number): ChatMessageFragment {
    return {
      __typename: "MemberJoinedChatMessage",
      id,
      createdDate: `2026-01-01T10:0${minute}:00Z`,
      member: { displayName: "Sam" },
    };
  }

  function thread(...messages: ChatMessageFragment[]) {
    return {
      kind: "loaded" as const,
      data: {
        edges: messages.map((node) => ({ node })),
        pageInfo: { hasPreviousPage: false, startCursor: null },
      },
    };
  }

  function renderConversation() {
    return renderWithMessages(<Conversation subscribeToEvents={listen} />);
  }

  async function open(...messages: ChatMessageFragment[]) {
    vi.mocked(readChatMessages).mockResolvedValue(thread(...messages));
    const view = renderConversation();
    await act(async () => {});
    return view;
  }

  function holdTheNextRead() {
    const answer = Promise.withResolvers<ReturnType<typeof thread>>();
    vi.mocked(readChatMessages).mockReturnValueOnce(answer.promise);
    return answer;
  }

  async function catchUp() {
    await act(async () => readAgain());
  }

  async function send(content: string) {
    const input = screen.getByPlaceholderText("Type a message…");
    fireEvent.change(input, { target: { value: content } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));
    expect(input).toHaveValue("");
  }

  async function arrive(chatMessage: ChatMessageFragment) {
    await act(async () =>
      emit({
        __typename: "ChatMessageSentEvent",
        chatRoomId: "1",
        chatRoom: {
          __typename: "DirectMessageChatRoom",
          id: "1",
          isRead: false,
          lastMessageDate: chatMessage.createdDate,
          lastMessage: chatMessage,
          members: { edges: [] },
        },
        chatMessage,
      }),
    );
  }

  async function lookAtTab(visibility: DocumentVisibilityState) {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  }

  function marked() {
    return vi.mocked(markChatRoomRead).mock.calls.map(([, { messageId }]) => messageId);
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(readChatRoom).mockResolvedValue({ kind: "loaded", data: room });
    vi.mocked(markChatRoomRead).mockResolvedValue({
      kind: "worked",
      data: { __typename: "ReadChatRoomResponse" },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("marks the newest message when the chat has loaded, and not before", async () => {
    const roomAnswer = Promise.withResolvers<Awaited<ReturnType<typeof readChatRoom>>>();
    vi.mocked(readChatRoom).mockReturnValue(roomAnswer.promise);
    await open(hello, joined("2", 2));
    expect(markChatRoomRead).not.toHaveBeenCalled();

    await act(async () => roomAnswer.resolve({ kind: "loaded", data: room }));

    expect(markChatRoomRead).toHaveBeenCalledExactlyOnceWith("alice", {
      chatRoomId: "1",
      messageId: "2",
    });
  });

  it("marks what an event brought while the chat was loading, once it is shown", async () => {
    const answer = holdTheNextRead();
    renderConversation();
    await arrive(missed);
    expect(markChatRoomRead).not.toHaveBeenCalled();

    await act(async () => answer.resolve(thread(hello)));

    expect(marked()).toEqual(["5"]);
  });

  it.each([
    ["messages", () => vi.mocked(readChatMessages).mockResolvedValueOnce({ kind: "failed" })],
    ["chat", () => vi.mocked(readChatRoom).mockResolvedValueOnce({ kind: "failed" })],
  ])("marks nothing when the %s could not be loaded", async (_what, fail) => {
    vi.mocked(readChatMessages).mockResolvedValue(thread(hello));
    fail();
    renderConversation();
    await screen.findByRole("button", { name: "Try again" });

    await arrive(missed);

    expect(markChatRoomRead).not.toHaveBeenCalled();
  });

  it("marks what a reading after a lost connection brings", async () => {
    await open(hello);
    vi.mocked(readChatMessages).mockResolvedValue(thread(hello, missed));

    await catchUp();

    expect(marked()).toEqual(["1", "5"]);
  });

  it("an event during the reading marks nothing until the reading worked", async () => {
    await open(hello);
    const answer = holdTheNextRead();
    await catchUp();

    await arrive(mine);
    expect(marked()).toEqual(["1"]);

    await act(async () => answer.resolve(thread(hello, missed)));
    expect(marked()).toEqual(["1", "6"]);
  });

  it("after a failed reading, one's own sent event marks nothing", async () => {
    vi.mocked(sendMessage).mockResolvedValue(workedWith(mine));
    await open(hello);
    vi.mocked(readChatMessages).mockResolvedValueOnce({ kind: "failed" });
    await catchUp();

    await send("message 6");
    await arrive(mine);

    expect(marked()).toEqual(["1"]);
  });

  it("a dropped answer marks nothing", async () => {
    const dropped = holdTheNextRead();
    vi.mocked(readChatMessages).mockResolvedValueOnce(thread(hello));
    renderConversation();
    await catchUp();
    expect(marked()).toEqual(["1"]);

    await act(async () => dropped.resolve(thread(hello, missed)));

    expect(marked()).toEqual(["1"]);
  });

  it("an answer from before the reading that failed marks nothing", async () => {
    const early = holdTheNextRead();
    vi.mocked(readChatMessages).mockResolvedValueOnce({ kind: "failed" });
    renderConversation();
    await catchUp();

    await act(async () => early.resolve(thread(hello)));

    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(markChatRoomRead).not.toHaveBeenCalled();
  });

  it("marks again after a lost connection, also when nothing is new", async () => {
    vi.mocked(markChatRoomRead).mockResolvedValueOnce({ kind: "failed" });
    await open(hello);
    vi.mocked(readChatMessages).mockResolvedValue(thread(text("1", 1)));

    await catchUp();

    expect(marked()).toEqual(["1", "1"]);
  });

  it("sending while a message was missed does not mark it", async () => {
    vi.mocked(sendMessage).mockResolvedValue(workedWith(mine));
    await open(hello);

    await send("message 6");
    expect(marked()).toEqual(["1"]);

    await arrive(mine);
    expect(marked()).toEqual(["1", "6"]);
  });

  it("a sent photo's answer marks nothing", async () => {
    acceptPhotos();
    vi.mocked(sendMessage).mockResolvedValue(workedWith(mine));
    vi.mocked(readChatMessages).mockResolvedValue(thread(hello));

    const caption = await sendPhoto();

    expect(caption).toHaveValue("");
    expect(marked()).toEqual(["1"]);
  });

  it("a hidden tab does not mark; coming back does, also when nothing is new", async () => {
    await lookAtTab("hidden");
    await open(hello);
    await arrive(missed);
    expect(markChatRoomRead).not.toHaveBeenCalled();

    await lookAtTab("visible");
    expect(marked()).toEqual(["5"]);

    await lookAtTab("hidden");
    await lookAtTab("visible");
    expect(marked()).toEqual(["5", "5"]);
  });

  it.each<[string, () => ReturnType<typeof markChatRoomRead>]>([
    [
      "is refused",
      async () => ({ kind: "refused", error: { __typename: "RefusedError", reference: "r-1" } }),
    ],
    ["fails", async () => ({ kind: "failed" })],
    ["gets no answer", () => Promise.reject(new Error("offline"))],
  ])("marking that %s shows nothing, and the next message is marked", async (_how, answer) => {
    vi.mocked(markChatRoomRead).mockImplementationOnce(answer);
    await open(hello);

    expect(marked()).toEqual(["1"]);
    expect(toast.add).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await arrive(missed);
    expect(marked()).toEqual(["1", "5"]);
  });
});
