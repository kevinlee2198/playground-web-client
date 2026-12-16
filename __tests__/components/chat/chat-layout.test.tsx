import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { Edge } from "@/lib/graphql-connection";
import type {
  ChatMessageNode,
  ChatRoomDetailNode,
  ChatRoomListNode,
  ChatUser,
} from "@/lib/types/chat";
import type { ChatEvent } from "@/lib/types/chat-event";

const mocks = vi.hoisted(() => ({
  loadChatRoom: vi.fn(),
  loadChatRooms: vi.fn(),
  loadMessages: vi.fn(),
  sendMessage: vi.fn(),
  subscription: {} as {
    onEvent?: (event: ChatEvent) => void;
    onReconnect?: () => Promise<void>;
  },
  createdRoom: { current: null as ChatRoomListNode | null },
  toastAdd: vi.fn(),
}));

vi.mock("@/app/[locale]/chat/actions", () => ({
  loadChatRoom: mocks.loadChatRoom,
  loadChatRooms: mocks.loadChatRooms,
  loadMessages: mocks.loadMessages,
  sendMessage: mocks.sendMessage,
  sendMediaMessage: vi.fn(),
  updateMessage: vi.fn(),
  deleteMessage: vi.fn(),
}));
vi.mock("@/app/[locale]/upload/actions", () => ({ requestChatMediaUpload: vi.fn() }));
vi.mock("@/hooks/use-chat-subscription", () => ({
  useChatSubscription: (options: typeof mocks.subscription) => {
    mocks.subscription.onEvent = options.onEvent;
    mocks.subscription.onReconnect = options.onReconnect;
  },
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/chat",
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/components/ui/toast", () => ({ toast: { add: mocks.toastAdd, close: vi.fn() } }));
vi.mock("@/components/ui/scroll-area", () => ({
  ScrollArea: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/chat/member-list-panel", () => ({ MemberListPanel: () => null }));
vi.mock("@/components/chat/create-chat-room-dialog", () => ({
  CreateChatRoomDialog: ({
    onRoomCreated,
  }: {
    onRoomCreated: (room: ChatRoomListNode) => void;
  }) => (
    <button type="button" onClick={() => onRoomCreated(mocks.createdRoom.current!)}>
      Finish creating
    </button>
  ),
}));
vi.mock("@/components/chat/message-list", () => ({
  MessageList: ({
    messages,
    editingMessageId,
    onReply,
    onStartEdit,
  }: {
    messages: Edge<ChatMessageNode>[];
    editingMessageId: string | null;
    onReply: (message: ChatMessageNode) => void;
    onStartEdit: (messageId: string) => void;
  }) => (
    <ul aria-label="Thread">
      {messages.map((edge) => (
        <li key={edge.node.id}>
          {edge.node.__typename === "TextChatMessage" ? edge.node.content : edge.node.id}
          {"deletedDate" in edge.node && edge.node.deletedDate ? " (deleted)" : ""}
          {editingMessageId === edge.node.id ? " (editing)" : ""}
          <button type="button" onClick={() => onReply(edge.node)}>
            Reply {edge.node.id}
          </button>
          <button type="button" onClick={() => onStartEdit(edge.node.id)}>
            Edit {edge.node.id}
          </button>
        </li>
      ))}
    </ul>
  ),
}));

import { ChatLayout } from "@/components/chat/chat-layout";
import { ConversationView } from "@/components/chat/conversation-view";

const me: ChatUser = { id: 1, displayName: "Me" } as ChatUser;
const other: ChatUser = { id: 2, displayName: "Other" } as ChatUser;

function text(id: string, content: string, minutesAgo = 5): ChatMessageNode {
  return {
    __typename: "TextChatMessage",
    id,
    createdDate: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content,
    user: other,
  } as unknown as ChatMessageNode;
}

function listRoom(id: string, name: string, last?: ChatMessageNode): ChatRoomListNode {
  return {
    __typename: "GroupChatRoom",
    id,
    name,
    createdDate: "2026-01-01T00:00:00Z",
    lastModifiedDate: null,
    members: { edges: [{ node: { user: me } }, { node: { user: other } }] },
    chatMessages: { edges: last ? [{ node: last }] : [] },
  } as ChatRoomListNode;
}

function detailRoom(id: string, name: string): ChatRoomDetailNode {
  return {
    __typename: "GroupChatRoom",
    id,
    name,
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
    members: {
      edges: [{ cursor: "m1", node: { id: "m1", user: me, role: "MEMBER", joinedDate: "" } }],
      pageInfo: { hasNextPage: false, hasPreviousPage: false, startCursor: null, endCursor: null },
    },
  } as ChatRoomDetailNode;
}

function page<T>(nodes: T[], hasMore = false) {
  return {
    edges: nodes.map((node, i) => ({ cursor: `c${i}`, node })),
    pageInfo: {
      hasNextPage: hasMore,
      hasPreviousPage: false,
      startCursor: null,
      endCursor: hasMore ? "next-cursor" : null,
    },
  };
}

const alpha = listRoom("r-alpha", "Alpha", text("a1", "alpha hello"));
const bravo = listRoom("r-bravo", "Bravo", text("b1", "bravo hello"));
const charlie = listRoom("r-charlie", "Charlie", text("c1", "charlie hello"));

const threads: Record<string, ChatMessageNode[]> = {
  "r-alpha": [text("a1", "alpha hello")],
  "r-bravo": [text("b1", "bravo hello")],
  "r-charlie": [text("c1", "charlie hello")],
};

function sent(room: ChatRoomListNode, message: ChatMessageNode): ChatEvent {
  return {
    __typename: "ChatMessageSentEvent",
    createdDate: message.createdDate,
    chatRoom: room,
    chatMessage: message,
  };
}

function roomNames() {
  return screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
}

function roomButton(name: string) {
  return screen.getAllByRole("button").find((b) => within(b).queryByRole("heading", { name }))!;
}

function emit(event: ChatEvent) {
  act(() => mocks.subscription.onEvent!(event));
}

let intersect: ((entries: { isIntersecting: boolean }[]) => void) | null = null;

class FakeIntersectionObserver {
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    intersect = callback;
  }
  observe() {}
  disconnect() {}
}

function renderLayout({
  rooms = [alpha, bravo, charlie],
  hasMore = false,
  initialRoomId = null as string | null,
} = {}) {
  const { edges, pageInfo } = page(rooms, hasMore);
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
      <ChatLayout
        initialRooms={edges}
        initialPageInfo={pageInfo}
        currentUser={me}
        initialRoomId={initialRoomId}
      />
    </NextIntlClientProvider>,
  );
}

function openRoom(roomId: string) {
  renderLayout({ initialRoomId: roomId });
  return screen.findByRole("list", { name: "Thread" });
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  mocks.loadChatRoom.mockImplementation(async (id: string) =>
    detailRoom(id, id.replace("r-", "")),
  );
  mocks.loadMessages.mockImplementation(async (id: string) => page(threads[id] ?? []));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  intersect = null;
});

describe("ChatLayout room list", () => {
  it("moves a room with a new message to the top and shows the message", () => {
    renderLayout();

    emit(sent(charlie, text("c2", "charlie news", 0)));

    expect(roomNames()).toEqual(["Charlie", "Alpha", "Bravo"]);
    expect(roomButton("Charlie")).toHaveTextContent("charlie news");
  });

  it("adds a room it has not seen yet at the top", () => {
    renderLayout();
    const delta = listRoom("r-delta", "Delta", text("d1", "delta first", 0));

    emit(sent(delta, text("d1", "delta first", 0)));

    expect(roomNames()).toEqual(["Delta", "Alpha", "Bravo", "Charlie"]);
    expect(roomButton("Delta")).toHaveTextContent("delta first");
  });

  it("removes a room the viewer was removed from", () => {
    renderLayout();

    emit({
      __typename: "ChatRoomMemberRemovedEvent",
      createdDate: "2026-01-01T00:00:00Z",
      chatRoom: bravo,
      userId: me.id,
    });

    expect(roomNames()).toEqual(["Alpha", "Charlie"]);
  });

  it("replaces the list on reconnect", async () => {
    mocks.loadChatRooms.mockResolvedValue(page([charlie]));
    renderLayout();

    await act(() => mocks.subscription.onReconnect!());

    expect(roomNames()).toEqual(["Charlie"]);
  });

  it("puts a newly created room at the top and opens it", async () => {
    mocks.createdRoom.current = listRoom("r-echo", "Echo");
    renderLayout();

    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));

    expect(roomNames()).toEqual(["Echo", "Alpha", "Bravo", "Charlie"]);
    expect(await screen.findByRole("heading", { level: 2, name: "echo" })).toBeInTheDocument();
  });

  it("loads the next page of rooms when the end of the list comes into view", async () => {
    mocks.loadChatRooms.mockResolvedValue(page([listRoom("r-fox", "Foxtrot")]));
    renderLayout({ rooms: [alpha, bravo], hasMore: true });

    await act(async () => intersect!([{ isIntersecting: true }]));

    expect(mocks.loadChatRooms).toHaveBeenCalledWith(20, "next-cursor");
    expect(roomNames()).toEqual(["Alpha", "Bravo", "Foxtrot"]);
  });
});

describe("ChatLayout reconnect paging", () => {
  it("pages from where the reconnected list ends", async () => {
    mocks.loadChatRooms
      .mockResolvedValueOnce(page([charlie], true))
      .mockResolvedValueOnce(page([listRoom("r-fox", "Foxtrot")]));
    renderLayout({ rooms: [alpha, bravo] });

    await act(() => mocks.subscription.onReconnect!());
    await act(async () => intersect!([{ isIntersecting: true }]));

    expect(mocks.loadChatRooms).toHaveBeenLastCalledWith(20, "next-cursor");
    expect(roomNames()).toEqual(["Charlie", "Foxtrot"]);
  });
});

describe("ChatLayout conversation", () => {
  it("adds a new message in the open room to the thread and the list", async () => {
    const thread = await openRoom("r-bravo");
    expect(within(thread).getByText("bravo hello")).toBeInTheDocument();

    emit(sent(bravo, text("b2", "bravo news", 0)));

    expect(within(thread).getByText("bravo news")).toBeInTheDocument();
    expect(roomNames()).toEqual(["Bravo", "Alpha", "Charlie"]);
    expect(roomButton("Bravo")).toHaveTextContent("bravo news");
  });

  it("applies an edit to a message in the open room", async () => {
    const thread = await openRoom("r-bravo");

    emit({
      __typename: "ChatMessageUpdatedEvent",
      createdDate: new Date().toISOString(),
      chatRoom: bravo,
      chatMessage: { ...text("b1", "bravo edited"), updatedDate: new Date().toISOString() } as ChatMessageNode,
    });

    expect(within(thread).getByText("bravo edited")).toBeInTheDocument();
    expect(within(thread).queryByText("bravo hello")).not.toBeInTheDocument();
  });

  it("leaves the open thread alone when another room gets a message", async () => {
    const thread = await openRoom("r-bravo");

    emit(sent(charlie, text("c2", "charlie news", 0)));

    expect(within(thread).queryByText("charlie news")).not.toBeInTheDocument();
    expect(within(thread).getAllByRole("listitem")).toHaveLength(1);
  });

  it("shows only the newly picked room's messages after switching rooms", async () => {
    renderLayout({ initialRoomId: "r-bravo" });
    await screen.findByText("bravo hello", { selector: "li" });

    fireEvent.click(roomButton("Alpha"));

    expect(await screen.findByText("alpha hello", { selector: "li" })).toBeInTheDocument();
    expect(screen.queryByText("bravo hello", { selector: "li" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "alpha" })).toBeInTheDocument();
  });

  it("shows a sent message in the thread and as the room's latest message", async () => {
    mocks.sendMessage.mockResolvedValue({
      success: true,
      chatMessage: { ...text("a2", "my reply", 0), user: me },
    });
    const thread = await openRoom("r-alpha");

    fireEvent.change(screen.getByPlaceholderText("Type a message..."), {
      target: { value: "my reply" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(within(thread).getByText("my reply")).toBeInTheDocument();
      expect(roomButton("Alpha")).toHaveTextContent("my reply");
    });
  });

  it("forgets a reply picked in one room after switching to another", async () => {
    mocks.sendMessage.mockResolvedValue({
      success: true,
      chatMessage: { ...text("a2", "hi alpha", 0), user: me },
    });
    const thread = await openRoom("r-bravo");
    fireEvent.click(within(thread).getByRole("button", { name: "Reply b1" }));

    fireEvent.click(roomButton("Alpha"));
    await screen.findByText("alpha hello", { selector: "li" });
    fireEvent.change(screen.getByPlaceholderText("Type a message..."), {
      target: { value: "hi alpha" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledTimes(1));
    expect(mocks.sendMessage).toHaveBeenCalledWith("r-alpha", "hi alpha", undefined);
  });

  it("abandons an edit of a message that gets deleted and marks it deleted", async () => {
    const thread = await openRoom("r-bravo");
    fireEvent.click(within(thread).getByRole("button", { name: "Edit b1" }));
    expect(within(thread).getByText(/\(editing\)/)).toBeInTheDocument();

    emit({
      __typename: "ChatMessageDeletedEvent",
      createdDate: new Date().toISOString(),
      chatRoom: bravo,
      chatMessage: { ...text("b1", "bravo hello"), deletedDate: new Date().toISOString() } as ChatMessageNode,
    });

    expect(within(thread).getByText(/\(deleted\)/)).toBeInTheDocument();
    expect(within(thread).queryByText(/\(editing\)/)).not.toBeInTheDocument();
    expect(mocks.toastAdd).toHaveBeenCalledWith({
      title: "This message changed, so your edit wasn't saved.",
      type: "info",
    });
  });

  it("stops listening for chat events when the conversation unmounts", async () => {
    const unsubscribe = vi.fn();
    const subscribeToEvents = vi.fn(() => unsubscribe);
    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
        <ConversationView
          roomId="r-alpha"
          currentUser={me}
          onBack={vi.fn()}
          onToggleMembers={vi.fn()}
          onLastMessageUpdate={vi.fn()}
          onRoomLoaded={vi.fn()}
          subscribeToEvents={subscribeToEvents}
          reconnectCounter={0}
        />
      </NextIntlClientProvider>,
    );
    await screen.findByRole("list", { name: "Thread" });
    expect(subscribeToEvents).toHaveBeenCalledTimes(1);

    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
