import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { Edge } from "@/lib/graphql-connection";
import { ChatRoomRole } from "@/graphql/enums.generated";
import type {
  ChatMessageNode,
  ChatRoomDetailNode,
  ChatRoomListNode,
  ChatRoomMemberNode,
  ChatUser,
} from "@/lib/types/chat";
import type { ChatEvent } from "@/lib/types/chat-event";

const mocks = vi.hoisted(() => ({
  loadChatRoom: vi.fn(),
  loadChatRooms: vi.fn(),
  loadMessages: vi.fn(),
  sendMessage: vi.fn(),
  removeMember: vi.fn(),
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
vi.mock("@/components/chat/member-list-panel", () => ({
  MemberListPanel: ({
    open,
    roomId,
    members,
    isDirectMessage,
    viewerCan,
    onMembersChange,
    onRoomRefresh,
  }: {
    open: boolean;
    roomId: string;
    members: Edge<ChatRoomMemberNode>[];
    isDirectMessage: boolean;
    viewerCan: ChatRoomDetailNode["viewerCan"];
    onMembersChange: (members: Edge<ChatRoomMemberNode>[]) => void;
    onRoomRefresh: () => void;
  }) =>
    open ? (
      <section aria-label="Member panel">
        <p>room {roomId}</p>
        <p>{isDirectMessage ? "direct message" : "group"}</p>
        <p>{viewerCan.removeMember ? "can remove" : "cannot remove"}</p>
        <ul>
          {members.map((edge) => (
            <li key={edge.node.id}>
              {edge.node.user.displayName}
              <button
                type="button"
                onClick={async () => {
                  await mocks.removeMember(roomId, edge.node.user.id);
                  onMembersChange(members.filter((e) => e !== edge));
                }}
              >
                Remove {edge.node.user.displayName}
              </button>
              <button
                type="button"
                onClick={() =>
                  onMembersChange(
                    members.map((e) =>
                      e === edge ? { ...e, node: { ...e.node, role: ChatRoomRole.OWNER } } : e,
                    ),
                  )
                }
              >
                Make {edge.node.user.displayName} owner
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onRoomRefresh}>
          Refresh room
        </button>
      </section>
    ) : null,
}));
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
    currentUserRole,
    editingMessageId,
    onReply,
    onStartEdit,
  }: {
    messages: Edge<ChatMessageNode>[];
    currentUserRole: ChatRoomRole | null;
    editingMessageId: string | null;
    onReply: (message: ChatMessageNode) => void;
    onStartEdit: (messageId: string) => void;
  }) => (
    <ul aria-label="Thread" data-role={currentUserRole}>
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

const me: ChatUser = { id: "1", displayName: "Me" } as ChatUser;
const other: ChatUser = { id: "2", displayName: "Other" } as ChatUser;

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
    chatRoomId: room.id,
    chatRoom: room,
    chatMessage: message,
  };
}

function memberAdded(room: ChatRoomListNode, user: ChatUser): ChatEvent {
  return {
    __typename: "ChatRoomMemberAddedEvent",
    createdDate: "2026-01-01T00:00:00Z",
    chatRoomId: room.id,
    chatRoom: room,
    member: { id: `m-${user.id}`, user, role: "MEMBER", joinedDate: "" } as ChatRoomMemberNode,
  };
}

function memberRemoved(room: ChatRoomListNode, user: ChatUser): ChatEvent {
  return {
    __typename: "ChatRoomMemberRemovedEvent",
    createdDate: "2026-01-01T00:00:00Z",
    chatRoomId: room.id,
    chatRoom: user.id === me.id ? null : room,
    userId: user.id,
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

    emit(memberRemoved(bravo, me));

    expect(roomNames()).toEqual(["Alpha", "Charlie"]);
  });

  it("ignores a message event for a room the viewer is no longer in", () => {
    renderLayout();

    emit({ ...sent(bravo, text("b2", "bravo news", 0)), chatRoom: null });

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(roomButton("Bravo")).toHaveTextContent("bravo hello");
  });

  it.each([
    ["ChatMessageUpdatedEvent", { ...text("b1", "bravo edited"), updatedDate: "2026-01-02T00:00:00Z" }],
    ["ChatMessageDeletedEvent", { ...text("b1", ""), content: null, deletedDate: "2026-01-02T00:00:00Z" }],
  ] as const)("ignores a %s for a room the viewer is no longer in", (__typename, message) => {
    renderLayout();

    emit({
      __typename,
      createdDate: "2026-01-02T00:00:00Z",
      chatRoomId: bravo.id,
      chatRoom: null,
      chatMessage: message as ChatMessageNode,
    });

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(roomButton("Bravo")).toHaveTextContent("bravo hello");
  });

  it("does not list a room the viewer was added to and has already left", () => {
    renderLayout();
    const delta = listRoom("r-delta", "Delta", text("d1", "delta first"));

    emit({ ...memberAdded(delta, me), chatRoom: null });

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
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
      chatRoomId: bravo.id,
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

  it("closes the open room when the viewer is removed from it", async () => {
    await openRoom("r-bravo");

    emit(memberRemoved(bravo, me));

    expect(roomNames()).toEqual(["Alpha", "Charlie"]);
    expect(screen.queryByRole("list", { name: "Thread" })).not.toBeInTheDocument();
    expect(screen.getByText("Select a conversation or start a new one")).toBeInTheDocument();
  });

  it("abandons an edit of a message that gets deleted and marks it deleted", async () => {
    const thread = await openRoom("r-bravo");
    fireEvent.click(within(thread).getByRole("button", { name: "Edit b1" }));
    expect(within(thread).getByText(/\(editing\)/)).toBeInTheDocument();

    emit({
      __typename: "ChatMessageDeletedEvent",
      createdDate: new Date().toISOString(),
      chatRoomId: bravo.id,
      chatRoom: bravo,
      chatMessage: { ...text("b1", "bravo hello"), content: null, deletedDate: new Date().toISOString() } as ChatMessageNode,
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
          onLastMessageUpdate={vi.fn()}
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

describe("ChatLayout member panel", () => {
  const alice = { id: "3", displayName: "Alice" } as ChatUser;
  const bob = { id: "4", displayName: "Bob" } as ChatUser;

  function withGuest(room: ChatRoomDetailNode, guest: ChatUser): ChatRoomDetailNode {
    return {
      ...room,
      members: {
        ...room.members,
        edges: [
          ...room.members.edges,
          { cursor: `${room.id}-guest`, node: { id: `${room.id}-guest`, user: guest, role: "MEMBER", joinedDate: "" } },
        ],
      },
    } as ChatRoomDetailNode;
  }

  const alphaRoom = {
    ...withGuest(detailRoom("r-alpha", "alpha"), alice),
    __typename: "DirectMessageChatRoom",
  } as ChatRoomDetailNode;
  const bravoRoom = withGuest(
    {
      ...detailRoom("r-bravo", "bravo"),
      viewerCan: { ...detailRoom("r-bravo", "bravo").viewerCan, removeMember: true },
    },
    bob,
  );

  function serveRooms(alphaAnswers: Promise<ChatRoomDetailNode>[] = []) {
    mocks.loadChatRoom.mockImplementation(async (id: string) => {
      if (id === "r-alpha") return alphaAnswers.shift() ?? alphaRoom;
      return id === "r-bravo" ? bravoRoom : detailRoom(id, id.replace("r-", ""));
    });
  }

  beforeEach(() => serveRooms());

  function openMembers() {
    fireEvent.click(screen.getByRole("button", { name: "Members" }));
    return screen.getByRole("region", { name: "Member panel" });
  }

  async function switchToBravo() {
    fireEvent.click(roomButton("Bravo"));
    await screen.findByText("bravo hello", { selector: "li" });
  }

  function expectBravoPanel(panel: HTMLElement) {
    expect(panel).toHaveTextContent("room r-bravo");
    expect(panel).toHaveTextContent("group");
    expect(panel).toHaveTextContent("can remove");
    expect(within(panel).getByText("Bob")).toBeInTheDocument();
    expect(within(panel).queryByText("Alice")).not.toBeInTheDocument();
  }

  it("shows the picked room's members when the previous room answers last", async () => {
    const alphaAnswer = Promise.withResolvers<ChatRoomDetailNode>();
    serveRooms([alphaAnswer.promise]);
    renderLayout({ initialRoomId: "r-alpha" });

    await switchToBravo();
    await act(async () => alphaAnswer.resolve(alphaRoom));

    expectBravoPanel(openMembers());
  });

  it("keeps the picked room's members when a member change in the previous room finishes after the switch", async () => {
    const removal = Promise.withResolvers<{ success: boolean }>();
    mocks.removeMember.mockReturnValue(removal.promise);
    await openRoom("r-alpha");
    fireEvent.click(within(openMembers()).getByRole("button", { name: "Remove Alice" }));

    await switchToBravo();
    await act(async () => removal.resolve({ success: true }));

    expect(mocks.removeMember).toHaveBeenCalledWith("r-alpha", alice.id);
    expectBravoPanel(openMembers());
  });

  it("keeps the picked room's members when a refresh of the previous room answers after the switch", async () => {
    const refresh = Promise.withResolvers<ChatRoomDetailNode>();
    serveRooms([Promise.resolve(alphaRoom), refresh.promise]);
    await openRoom("r-alpha");
    fireEvent.click(within(openMembers()).getByRole("button", { name: "Refresh room" }));

    await switchToBravo();
    await act(async () => refresh.resolve(alphaRoom));

    expectBravoPanel(openMembers());
  });

  it("applies a member change to the open room's panel", async () => {
    mocks.removeMember.mockResolvedValue({ success: true });
    await openRoom("r-bravo");
    const panel = openMembers();

    fireEvent.click(within(panel).getByRole("button", { name: "Remove Bob" }));

    await waitFor(() => expect(within(panel).queryByText("Bob")).not.toBeInTheDocument());
    expect(within(panel).getByText("Me")).toBeInTheDocument();
  });

  it("gives the message list the viewer's new role after a role change in the panel", async () => {
    await openRoom("r-bravo");
    const thread = screen.getByRole("list", { name: "Thread" });
    expect(thread).toHaveAttribute("data-role", "MEMBER");

    fireEvent.click(within(openMembers()).getByRole("button", { name: "Make Me owner" }));

    expect(thread).toHaveAttribute("data-role", "OWNER");
  });

  it("shows the refreshed members of the open room", async () => {
    await openRoom("r-bravo");
    const panel = openMembers();
    mocks.loadChatRoom.mockResolvedValue(withGuest(bravoRoom, alice));

    fireEvent.click(within(panel).getByRole("button", { name: "Refresh room" }));

    expect(await within(panel).findByText("Alice")).toBeInTheDocument();
    expect(within(panel).getByText("Bob")).toBeInTheDocument();
  });

  it("adds and removes other members of the open room as their events arrive", async () => {
    await openRoom("r-bravo");
    const panel = openMembers();
    const aliceJoined = memberAdded(bravo, alice);

    emit(aliceJoined);
    emit(aliceJoined);
    expect(within(panel).getAllByText("Alice")).toHaveLength(1);

    emit(memberRemoved(bravo, bob));
    expect(within(panel).queryByText("Bob")).not.toBeInTheDocument();
    expect(within(panel).getByText("Alice")).toBeInTheDocument();
  });

  it("leaves the open room's members alone when another room's membership changes", async () => {
    await openRoom("r-bravo");
    const panel = openMembers();

    emit(memberAdded(charlie, alice));
    emit(memberRemoved(charlie, bob));

    expect(within(panel).queryByText("Alice")).not.toBeInTheDocument();
    expect(within(panel).getByText("Bob")).toBeInTheDocument();
  });

  it("adds another member to the open room when the event arrives without the room", async () => {
    await openRoom("r-bravo");
    const panel = openMembers();

    emit({ ...memberAdded(bravo, alice), chatRoom: null });

    expect(within(panel).getByText("Alice")).toBeInTheDocument();
  });

  it("goes by the event's room id, not the room, to pick the open conversation's events", async () => {
    let listener!: (event: ChatEvent) => void;
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
        <ConversationView
          roomId="r-bravo"
          currentUser={me}
          onBack={vi.fn()}
          onLastMessageUpdate={vi.fn()}
          subscribeToEvents={(next) => {
            listener = next;
            return vi.fn();
          }}
          reconnectCounter={0}
        />
      </NextIntlClientProvider>,
    );
    const thread = await screen.findByRole("list", { name: "Thread" });
    const panel = openMembers();

    act(() => {
      listener({ ...memberAdded(bravo, alice), chatRoom: null });
      listener({ ...sent(bravo, text("b2", "bravo news", 0)), chatRoom: null });
      listener({ ...memberRemoved(charlie, bob), chatRoom: null });
      listener({ ...sent(charlie, text("c2", "charlie news", 0)), chatRoom: null });
    });

    expect(within(panel).getByText("Alice")).toBeInTheDocument();
    expect(within(panel).getByText("Bob")).toBeInTheDocument();
    expect(within(thread).getByText("bravo news")).toBeInTheDocument();
    expect(within(thread).queryByText("charlie news")).not.toBeInTheDocument();
  });

  it("does not open on another room's members while a new room is still loading", async () => {
    await openRoom("r-alpha");
    fireEvent.click(screen.getByRole("button", { name: "Members" }));
    emit(memberRemoved(alpha, me));
    const echoAnswer = Promise.withResolvers<ChatRoomDetailNode>();
    mocks.loadChatRoom.mockReturnValue(echoAnswer.promise);
    mocks.createdRoom.current = listRoom("r-echo", "Echo");

    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));

    expect(screen.getByText("Loading conversation…")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Member panel" })).not.toBeInTheDocument();

    await act(async () => echoAnswer.resolve(detailRoom("r-echo", "echo")));

    expect(screen.getByRole("heading", { level: 2, name: "echo" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Member panel" })).not.toBeInTheDocument();
  });
});
