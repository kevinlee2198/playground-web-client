import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { ChatRoomRole } from "@/graphql/enums.generated";
import type {
  ChatRoomMemberFragment,
  ChatRoomMemberRowFragment,
} from "@/components/chat/member-list-panel.generated";
import type {
  ChatMessage_TextChatMessage_Fragment,
  ChatMessageFragment,
} from "@/components/chat/message-list.generated";
import type { ChatMessagesPage } from "@/app/api/read/chat-messages/read-chat-messages";
import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import type { ChatEvent, ChatRoomEvent } from "@/hooks/use-chat-events";
import type { useChange } from "@/hooks/use-change";
import type { ReadResult } from "@/lib/graphql/read-for";
import type { LiveState } from "@/lib/graphql/subscribe-live";
import type { addChatMembers } from "@/components/chat/actions";
import {
  addMembers,
  type MembersChange,
  type OpenChatRoom,
  removeMemberOf,
  transferOwnershipTo,
} from "@/components/chat/chat-members";

type ChatUser = ChatRoomMemberFragment["user"];

const mocks = vi.hoisted(() => ({
  readChatRoom: vi.fn(),
  readChatRooms: vi.fn(),
  readChatMessages: vi.fn(),
  sendMessage: vi.fn(),
  editMessage: vi.fn(),
  deleteMessage: vi.fn(),
  addChatMembers: vi.fn(),
  removeMember: vi.fn(),
  leaveChat: vi.fn(),
  markChatRoomRead: vi.fn(),
  requestChatMediaUpload: vi.fn(),
  uploadToS3: vi.fn(),
  subscribeLive: vi.fn(),
  createdRoom: { current: null as ChatRoomNode | null },
  toastAdd: vi.fn(),
}));

vi.mock("@/components/chat/actions", () => ({
  sendMessage: mocks.sendMessage,
  editMessage: mocks.editMessage,
  deleteMessage: mocks.deleteMessage,
  markChatRoomRead: mocks.markChatRoomRead,
}));
vi.mock("@/lib/s3-upload", () => ({ uploadToS3: mocks.uploadToS3 }));
vi.mock("@/app/api/read/chat-rooms/read-chat-rooms", () => ({
  readChatRooms: mocks.readChatRooms,
}));
vi.mock("@/app/api/read/chat-room/read-chat-room", () => ({ readChatRoom: mocks.readChatRoom }));
vi.mock("@/app/api/read/chat-messages/read-chat-messages", () => ({
  readChatMessages: mocks.readChatMessages,
}));
vi.mock("@/app/[locale]/upload/actions", () => ({
  requestChatMediaUpload: mocks.requestChatMediaUpload,
}));
vi.mock("@/lib/graphql/ws-client", () => ({ getGraphQLWsClient: () => ({}) }));
vi.mock("@/lib/graphql/subscribe-live", () => ({ subscribeLive: mocks.subscribeLive }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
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
    canAddMember,
    change: [, send],
    onMembersChange,
    onLeft,
    onReadAgain,
  }: {
    open: boolean;
    roomId: string;
    members: OpenChatRoom["members"];
    isDirectMessage: boolean;
    canAddMember: boolean;
    change: ReturnType<typeof useChange>;
    onMembersChange: (change: MembersChange) => void;
    onLeft: () => void;
    onReadAgain: () => void;
  }) =>
    open ? (
      <section aria-label="Member panel">
        <button type="button" onClick={onReadAgain}>
          Be refused
        </button>
        <button
          type="button"
          onClick={() =>
            send((): ReturnType<typeof addChatMembers> => mocks.addChatMembers(), {
              worked: ({ members: added }) => onMembersChange(addMembers(added)),
            })
          }
        >
          Add somebody
        </button>
        <button
          type="button"
          onClick={async () => {
            await mocks.leaveChat(roomId);
            onLeft();
          }}
        >
          Leave
        </button>
        <p>room {roomId}</p>
        <p>{isDirectMessage ? "direct message" : "group"}</p>
        <p>{canAddMember ? "can add" : "cannot add"}</p>
        <ul>
          {members.edges.map((edge) => (
            <li key={edge.node.id}>
              {edge.node.user.displayName}
              {edge.node.canRemove ? <span>removable</span> : null}
              <button
                type="button"
                onClick={async () => {
                  await mocks.removeMember(roomId, edge.node.user.id);
                  onMembersChange(removeMemberOf(edge.node.user.id));
                }}
              >
                Remove {edge.node.user.displayName}
              </button>
              <button
                type="button"
                onClick={() => {
                  onMembersChange(transferOwnershipTo(edge.node.user.id));
                  onReadAgain();
                }}
              >
                Make {edge.node.user.displayName} owner
              </button>
            </li>
          ))}
        </ul>
      </section>
    ) : null,
}));
vi.mock("@/components/chat/create-chat-room-dialog", () => ({
  CreateChatRoomDialog: ({
    open,
    onRoomCreated,
  }: {
    open: boolean;
    onRoomCreated: (room: ChatRoomNode) => void;
  }) => (
    <>
      {open ? <div role="dialog" aria-label="New Chat" /> : null}
      <button type="button" onClick={() => onRoomCreated(mocks.createdRoom.current!)}>
        Finish creating
      </button>
    </>
  ),
}));
vi.mock("@/components/chat/message-list", () => ({
  MessageList: ({
    messages,
    canSendMessage,
    canModerateMessages,
    editingMessageId,
    keptEdit,
    onReply,
    onEditChange,
    onSaveEdit,
    onDelete,
    hasOlderMessages,
    olderFailure,
    onLoadOlder,
  }: {
    messages: { node: ChatMessageFragment }[];
    canSendMessage: boolean;
    canModerateMessages: boolean;
    editingMessageId: string | null;
    keptEdit: { messageId: string; content: string } | null;
    onReply: (message: ChatMessageFragment) => void;
    onEditChange: (messageId: string, content: string) => void;
    onSaveEdit: (messageId: string, content: string) => void;
    onDelete: (messageId: string) => void;
    hasOlderMessages: boolean;
    olderFailure: "signIn" | "failed" | null;
    onLoadOlder: () => void;
  }) => (
    <ul aria-label="Thread" data-can-moderate={canModerateMessages}>
      {hasOlderMessages ? (
        <button type="button" onClick={onLoadOlder}>
          Load older
        </button>
      ) : null}
      {olderFailure ? <li>older: {olderFailure}</li> : null}
      {messages.map((edge) => (
        <li key={edge.node.id}>
          {edge.node.__typename === "TextChatMessage" ? edge.node.content : edge.node.id}
          {"deletedDate" in edge.node && edge.node.deletedDate ? " (deleted)" : ""}
          {editingMessageId === edge.node.id ? " (editing)" : ""}
          {editingMessageId === edge.node.id ? (
            <input
              aria-label="Edited text"
              defaultValue={keptEdit?.content}
              onChange={(e) => onEditChange(edge.node.id, e.target.value)}
            />
          ) : null}
          {canSendMessage ? (
            <button type="button" onClick={() => onReply(edge.node)}>
              Reply {edge.node.id}
            </button>
          ) : null}
          <button type="button" onClick={() => onEditChange(edge.node.id, "")}>
            Edit {edge.node.id}
          </button>
          <button type="button" onClick={() => onSaveEdit(edge.node.id, "my edit")}>
            Save {edge.node.id}
          </button>
          <button type="button" onClick={() => onDelete(edge.node.id)}>
            Delete {edge.node.id}
          </button>
        </li>
      ))}
    </ul>
  ),
}));

import { ChatLayout } from "@/components/chat/chat-layout";
import { ConversationView } from "@/components/chat/conversation-view";
import { createUnsentByRoom } from "@/components/chat/unsent";

const me: ChatUser = { id: "1", displayName: "Me" };
const other: ChatUser = { id: "2", displayName: "Other" };
const bob: ChatUser = { id: "4", displayName: "Bob" };

function text(
  id: string,
  content: string,
  minutesAgo = 5,
): ChatMessage_TextChatMessage_Fragment {
  return {
    __typename: "TextChatMessage",
    id,
    createdDate: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content,
    user: { ...other, firstName: null, lastName: null },
  };
}

function listRoom(
  id: string,
  name: string,
  last?: ChatMessageFragment,
  lastMessageDate = last?.createdDate ?? "2026-01-01T00:00:00Z",
): ChatRoomNode {
  return {
    __typename: "GroupChatRoom",
    id,
    name,
    isRead: true,
    lastMessageDate,
    lastMessage: last ?? null,
    members: { edges: [{ node: { user: me } }, { node: { user: other } }] },
  };
}

function memberRow(id: string, user: ChatUser, canRemove = false): ChatRoomMemberRowFragment {
  return { id, user, role: ChatRoomRole.MEMBER, joinedDate: "", canRemove, canChangeRole: false };
}

function detailRoom(id: string, name: string): ChatRoom {
  return {
    __typename: "GroupChatRoom",
    id,
    name,
    canSendMessage: true,
    canAddMember: false,
    canModerateMessages: false,
    canLeave: false,
    members: {
      edges: [{ node: memberRow("m1", me) }],
      pageInfo: { hasNextPage: false, endCursor: null },
    },
  };
}

function withGuest(room: ChatRoom, guest: ChatUser): ChatRoom {
  return {
    ...room,
    members: {
      ...room.members,
      edges: [
        ...room.members.edges,
        { node: memberRow(`${room.id}-guest`, guest) },
      ],
    },
  };
}

function page<T>(nodes: T[], hasMore = false) {
  return {
    edges: nodes.map((node) => ({ node })),
    pageInfo: {
      hasNextPage: hasMore,
      hasPreviousPage: false,
      startCursor: null,
      endCursor: hasMore ? "next-cursor" : null,
    },
  };
}

const alpha = listRoom("r-alpha", "Alpha", text("a1", "alpha hello"));
const bravo = listRoom("r-bravo", "Bravo", text("b1", "bravo hello", 6));
const foxtrot = listRoom("r-fox", "Foxtrot");
const charlie = listRoom("r-charlie", "Charlie", text("c1", "charlie hello", 7));

function answered<T>(data: T) {
  return { kind: "loaded" as const, data };
}

function loaded<T>(nodes: T[], hasMore = false) {
  return answered(page(nodes, hasMore));
}

function workedWith(chatMessage: ChatMessageFragment) {
  return { kind: "worked" as const, data: { chatMessage } };
}

const refused = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
} as const;

function unreachable() {
  return Promise.reject(new Error("offline"));
}

const somethingWentWrong = { title: "Something went wrong. Try again.", type: "error" };

type RoomsAnswer = ReadResult<ReturnType<typeof page<ChatRoomNode>>>;
type RoomAnswer = ReadResult<ChatRoom>;
type MessagesAnswer = ReadResult<ChatMessagesPage>;

const threads: Record<string, ChatMessageFragment[]> = {
  "r-alpha": [text("a1", "alpha hello")],
  "r-bravo": [text("b1", "bravo hello")],
  "r-charlie": [text("c1", "charlie hello")],
};

function sent(
  room: ChatRoomNode,
  message: ChatMessageFragment,
  lastMessageDate = message.createdDate,
): ChatRoomEvent {
  return {
    __typename: "ChatMessageSentEvent",
    chatRoomId: room.id,
    chatRoom: { ...room, lastMessageDate, lastMessage: message },
    chatMessage: message,
  };
}

function edited(message: ChatMessageFragment, room = alpha): ChatRoomEvent {
  return {
    __typename: "ChatMessageUpdatedEvent",
    chatRoomId: room.id,
    chatRoom: room,
    chatMessage: message,
  };
}

function wasRead(room: ChatRoomNode): ChatRoomEvent {
  return {
    __typename: "ChatRoomReadEvent",
    chatRoomId: room.id,
    chatRoom: { ...room, isRead: true },
  };
}

function unread(room: ChatRoomNode): ChatRoomNode {
  return { ...room, isRead: false };
}

function memberAdded(room: ChatRoomNode, user: ChatUser): ChatRoomEvent {
  return {
    __typename: "ChatRoomMemberAddedEvent",
    chatRoomId: room.id,
    chatRoom: room,
    member: { id: `m-${user.id}`, user, role: ChatRoomRole.MEMBER, joinedDate: "" },
  };
}

function memberRemoved(room: ChatRoomNode, user: ChatUser): ChatRoomEvent {
  return {
    __typename: "ChatRoomMemberRemovedEvent",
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

function roomsWithADot() {
  return roomNames().filter((name) => within(roomButton(name!)).queryByText("New messages"));
}

function showTab(visibility: DocumentVisibilityState) {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
  fireEvent(document, new Event("visibilitychange"));
}

function live() {
  return mocks.subscribeLive.mock.lastCall![3];
}

function emit(event: ChatEvent) {
  act(() => live().next({ data: { chatEvents: event } }));
}

async function emitAndRead(event: ChatEvent) {
  await act(async () => live().next({ data: { chatEvents: event } }));
}

function report(state: LiveState) {
  act(() => live().onState(state));
}

function typeMessage(content: string) {
  fireEvent.change(screen.getByPlaceholderText("Type a message…"), {
    target: { value: content },
  });
}

function untilAborted(signal?: AbortSignal) {
  return new Promise<{ kind: "failed" }>((resolve) =>
    signal?.addEventListener("abort", () => resolve({ kind: "failed" })),
  );
}

let intersect: ((entries: { isIntersecting: boolean }[]) => void) | null = null;

class FakeIntersectionObserver {
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    intersect = callback;
  }
  observe() {}
  disconnect() {}
}

function chatLayout(rooms: ChatRoomNode[], hasMore: boolean) {
  return (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
      <ChatLayout firstPage={page(rooms, hasMore)} currentUserId={me.id} />
    </NextIntlClientProvider>
  );
}

function renderLayout({
  rooms = [alpha, bravo, charlie],
  hasMore = false,
  roomInAddress = null as string | null,
  wrapper = undefined as typeof StrictMode | undefined,
} = {}) {
  if (roomInAddress) window.history.replaceState(null, "", `/en/chat?room=${roomInAddress}`);
  return render(chatLayout(rooms, hasMore), { wrapper });
}

async function openRoom(roomId: string) {
  renderLayout({ roomInAddress: roomId });
  const thread = await screen.findByRole("list", { name: "Thread" });
  await untilEffectsRan();
  return thread;
}

async function untilEffectsRan() {
  await act(async () => {});
}

async function reachTheEnd() {
  await act(async () => intersect!([{ isIntersecting: true }]));
}

async function goLive() {
  await emitAndRead({ __typename: "ChatEventsStartedEvent" });
}

function thread() {
  return screen.getByRole("list", { name: "Thread" });
}

function address() {
  return window.location.pathname + window.location.search;
}

beforeEach(() => {
  window.history.replaceState(null, "", "/en/chat");
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  mocks.readChatRooms.mockReset().mockResolvedValue(loaded([alpha, bravo, charlie]));
  mocks.readChatRoom.mockReset().mockImplementation(async ({ id }: { id: string }) =>
    answered(detailRoom(id, id.replace("r-", ""))),
  );
  mocks.readChatMessages.mockReset().mockImplementation(
    async ({ chatRoomId }: { chatRoomId: string }) => loaded(threads[chatRoomId] ?? []),
  );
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

  it.each([
    ["a new message", sent(bravo, text("b2", "bravo news", 0))],
    ["an edited message", edited(text("b1", "bravo edited"), bravo)],
    ["another member who was added", memberAdded(bravo, bob)],
    ["another member who was removed", memberRemoved(bravo, bob)],
    ["reading it", wasRead(bravo)],
  ])(
    "takes the entry out when the event says the person is no longer in the room: %s",
    async (_what, event) => {
      await openRoom("r-bravo");

      emit({ ...event, chatRoom: null });

      expect(roomNames()).toEqual(["Alpha", "Charlie"]);
      expect(screen.queryByRole("list", { name: "Thread" })).not.toBeInTheDocument();
    },
  );

  it.each([
    ["loaded", bravo, ["Bravo two", "Alpha", "Charlie"]],
    ["not loaded", foxtrot, ["Foxtrot two", "Alpha", "Bravo", "Charlie"]],
  ])("takes the whole entry from an event, also when its chat was %s", (_what, room, names) => {
    renderLayout();
    const [name] = names;

    emit(sent({ ...unread(room), name } as ChatRoomNode, text("n1", "some news", 0)));

    expect(roomNames()).toEqual(names);
    expect(roomButton(name)).toHaveTextContent("some news");
    expect(roomsWithADot()).toEqual([name]);
  });

  it.each([
    ["loaded", charlie],
    ["not loaded", listRoom("r-delta", "Delta", text("d1", "delta hello", 8))],
  ])("an old message edited in a chat that is %s leaves its last line alone", (_what, room) => {
    renderLayout();

    emit(edited({ ...text("old", "old words", 90), updatedDate: new Date().toISOString() }, room));

    const [name] = roomNames().slice(-1);
    expect(roomButton(name!)).toHaveTextContent(/(charlie|delta) hello/);
    expect(screen.queryByText(/old words/)).not.toBeInTheDocument();
  });

  it("keeps a renamed or edited chat in its place", () => {
    renderLayout();
    const line = { ...text("b1", "bravo edited", 6), updatedDate: new Date().toISOString() };

    emit(edited(line, { ...bravo, name: "Bravo renamed", lastMessage: line } as ChatRoomNode));

    expect(roomNames()).toEqual(["Alpha", "Bravo renamed", "Charlie"]);
    expect(roomButton("Bravo renamed")).toHaveTextContent("bravo edited");
  });

  it.each(["ChatMessageSentEvent", "ChatMessageUpdatedEvent"] as const)(
    "changes only the list when the message of a %s is null",
    async (__typename) => {
      const thread = await openRoom("r-bravo");
      const shown = thread.textContent;

      emit({
        __typename,
        chatRoomId: bravo.id,
        chatRoom: { ...bravo, name: "Bravo renamed" } as ChatRoomNode,
        chatMessage: null,
      });

      expect(roomNames()).toEqual(["Alpha", "Bravo renamed", "Charlie"]);
      expect(roomButton("Bravo renamed")).toHaveTextContent("bravo hello");
      expect(thread.textContent).toBe(shown);
    },
  );

  it("does not list a room the viewer was added to and has already left", () => {
    renderLayout();
    const delta = listRoom("r-delta", "Delta", text("d1", "delta first"));

    emit({ ...memberAdded(delta, me), chatRoom: null });

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("replaces the list on reconnect", async () => {
    renderLayout();
    mocks.readChatRooms.mockResolvedValue(loaded([charlie]));

    await goLive();

    expect(roomNames()).toEqual(["Charlie"]);
  });

  it("puts a newly created room at the top and opens it", async () => {
    mocks.createdRoom.current = listRoom("r-echo", "Echo", undefined, new Date().toISOString());
    renderLayout();

    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));

    expect(roomNames()).toEqual(["Echo", "Alpha", "Bravo", "Charlie"]);
    expect(await screen.findByRole("heading", { level: 2, name: "echo" })).toBeInTheDocument();
  });

  it("opens a chat that was there already, and lists it once", async () => {
    mocks.createdRoom.current = bravo;
    renderLayout();

    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(await screen.findByRole("heading", { level: 2, name: "bravo" })).toBeInTheDocument();
  });

  it("loads the next page of rooms when the end of the list comes into view", async () => {
    mocks.readChatRooms.mockResolvedValue(loaded([foxtrot]));
    renderLayout({ rooms: [alpha, bravo], hasMore: true });

    await reachTheEnd();

    expect(mocks.readChatRooms.mock.calls).toEqual([[{ after: "next-cursor" }]]);
    expect(roomNames()).toEqual(["Alpha", "Bravo", "Foxtrot"]);
  });
});

describe("ChatLayout dots", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the server's dots when the page is opened, until the chat was read elsewhere", () => {
    renderLayout({ rooms: [alpha, unread(bravo), charlie] });
    expect(roomsWithADot()).toEqual(["Bravo"]);

    emit(wasRead(bravo));
    expect(roomsWithADot()).toEqual([]);
  });

  it("leaves the dot off the selected chat only while the tab is visible", () => {
    renderLayout({ rooms: [unread(alpha), unread(bravo)], roomInAddress: "r-alpha" });
    expect(roomsWithADot()).toEqual(["Bravo"]);

    showTab("hidden");
    expect(roomsWithADot()).toEqual(["Alpha", "Bravo"]);

    showTab("visible");
    expect(roomsWithADot()).toEqual(["Bravo"]);
  });

  it("does not send a dot for the selected chat with the page, which would flash", () => {
    window.history.replaceState(null, "", "/en/chat?room=r-alpha");

    const html = renderToString(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
        <ChatLayout firstPage={page([unread(alpha), unread(bravo)])} currentUserId={me.id} />
      </NextIntlClientProvider>,
    );

    expect(html.match(/New messages/g)).toHaveLength(1);
  });

  it("does not clear the dot by itself when a chat was opened and another one is picked", () => {
    renderLayout({ rooms: [unread(alpha), bravo] });

    fireEvent.click(roomButton("Alpha"));
    fireEvent.click(roomButton("Bravo"));

    expect(roomsWithADot()).toEqual(["Alpha"]);
  });

  it("closes the chat with Back, so that its next message gets a dot", async () => {
    await openRoom("r-alpha");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.queryByRole("list", { name: "Thread" })).not.toBeInTheDocument();
    expect(address()).toBe("/en/chat");

    emit(sent(unread(alpha), text("a2", "alpha news", 0)));
    expect(roomsWithADot()).toEqual(["Alpha"]);
  });

  it("does not take the second tap of a double tap on Back for a press on New Chat, which appears there", async () => {
    await openRoom("r-alpha");
    const pressedAt = performance.now();
    const clock = vi.spyOn(performance, "now").mockReturnValue(pressedAt);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    const newChat = screen.getByRole("button", { name: "New Chat" });

    clock.mockReturnValue(pressedAt + 300);
    fireEvent.click(newChat);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    clock.mockReturnValue(pressedAt + 1000);
    fireEvent.click(newChat);
    expect(screen.getByRole("dialog", { name: "New Chat" })).toBeInTheDocument();
  });
});

describe("ChatLayout order of the list", () => {
  const laterDate = "2026-03-01T11:00:00Z";
  const wholeSecond = "2026-03-01T10:00:00Z";
  const halfASecondLater = "2026-03-01T10:00:00.500Z";
  const later = listRoom("r-later", "Later", undefined, laterDate);
  const between = listRoom("r-between", "Between", undefined, halfASecondLater);
  const earlier = listRoom("r-earlier", "Earlier", undefined, wholeSecond);

  it.each<[string, () => Promise<void> | void]>([
    ["an event", () => emit(memberAdded(between, me))],
    [
      "a page",
      () => {
        mocks.readChatRooms.mockResolvedValue(loaded([between]));
        return reachTheEnd();
      },
    ],
    [
      "a new chat",
      () => {
        mocks.createdRoom.current = between;
        fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));
      },
    ],
  ])("puts a chat where its date belongs when it comes from %s", async (_what, bring) => {
    renderLayout({ rooms: [later, earlier], hasMore: true });

    await bring();

    expect(roomNames()).toEqual(["Later", "Between", "Earlier"]);
  });

  it("leaves a chat in its place when somebody joins it", () => {
    renderLayout();
    const { id, createdDate } = text("c2", "", 0);

    emit(
      sent(
        charlie,
        { __typename: "MemberJoinedChatMessage", id, createdDate, member: bob },
        charlie.lastMessageDate,
      ),
    );

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(roomButton("Charlie")).toHaveTextContent("Bob");
  });

  it("orders two chats with the same date as the server does, the higher id first", () => {
    renderLayout({ rooms: [listRoom("9", "Nine", undefined, laterDate)] });

    emit(memberAdded(listRoom("10", "Ten", undefined, laterDate), me));

    expect(roomNames()).toEqual(["Ten", "Nine"]);
  });
});

describe("ChatLayout reads of the list and live events", () => {
  let answer: PromiseWithResolvers<RoomsAnswer>;

  beforeEach(() => {
    answer = Promise.withResolvers();
  });

  function holdTheNextRead() {
    mocks.readChatRooms.mockReturnValueOnce(answer.promise);
  }

  it("shows the chats of now when the page was rendered a while ago", async () => {
    mocks.readChatRooms.mockResolvedValueOnce(loaded([alpha, foxtrot]));
    renderLayout({ rooms: [alpha] });

    await goLive();

    expect(roomNames()).toEqual(["Alpha", "Foxtrot"]);
  });

  it("does not read the list again when chats are picked", async () => {
    renderLayout();
    await goLive();
    fireEvent.click(roomButton("Alpha"));
    await screen.findByText("alpha hello", { selector: "li" });

    fireEvent.click(roomButton("Bravo"));
    await screen.findByText("bravo hello", { selector: "li" });

    expect(mocks.readChatRooms.mock.calls).toEqual([[{}]]);
  });

  it("does not list a chat twice when an event brings it up while its page is read", async () => {
    renderLayout({ rooms: [alpha], hasMore: true });
    holdTheNextRead();
    await reachTheEnd();

    emit(sent(foxtrot, text("f2", "foxtrot news", 0)));
    await act(async () => answer.resolve(loaded([foxtrot, listRoom("r-golf", "Golf")])));

    expect(roomNames()).toEqual(["Foxtrot", "Alpha", "Golf"]);
    expect(roomButton("Foxtrot")).toHaveTextContent("foxtrot news");
  });

  it("keeps out a chat the viewer was removed from while its page is read", async () => {
    renderLayout({ rooms: [alpha], hasMore: true });
    holdTheNextRead();
    await reachTheEnd();

    emit(memberRemoved(foxtrot, me));
    await act(async () => answer.resolve(loaded([foxtrot])));

    expect(roomNames()).toEqual(["Alpha"]);
  });

  it("applies a message that arrives while the list is read again", async () => {
    renderLayout();
    holdTheNextRead();
    await goLive();

    emit(sent(charlie, text("c2", "charlie news", 0)));
    await act(async () => answer.resolve(loaded([alpha, bravo, charlie])));

    expect(roomNames()).toEqual(["Charlie", "Alpha", "Bravo"]);
    expect(roomButton("Charlie")).toHaveTextContent("charlie news");
  });

  it("asks again for a page that was asked for before the list was read again", async () => {
    renderLayout({ rooms: [alpha], hasMore: true });
    holdTheNextRead();
    await reachTheEnd();
    mocks.readChatRooms
      .mockResolvedValueOnce(loaded([alpha], true))
      .mockResolvedValueOnce(loaded([charlie]));
    await goLive();

    await act(async () => answer.resolve(loaded([foxtrot])));
    expect(roomNames()).toEqual(["Alpha"]);

    await reachTheEnd();
    expect(roomNames()).toEqual(["Alpha", "Charlie"]);
  });

  it.each(["before", "after"])(
    "asks once for a page that is read beside the list and answers %s it",
    async (order) => {
      renderLayout({ rooms: [alpha], hasMore: true });
      holdTheNextRead();
      await goLive();
      const next = Promise.withResolvers<RoomsAnswer>();
      mocks.readChatRooms.mockReturnValueOnce(next.promise);
      await reachTheEnd();

      const answers = [
        () => next.resolve(loaded([foxtrot])),
        () => answer.resolve(loaded([alpha], true)),
      ];
      for (const give of order === "before" ? answers : answers.toReversed()) {
        await act(async () => give());
      }

      expect(roomNames()).toEqual(["Alpha", "Foxtrot"]);
      expect(mocks.readChatRooms.mock.calls).toEqual([[{}], [{ after: "next-cursor" }]]);
    },
  );

  it("keeps the newer of two reads of the list when the older one answers last", async () => {
    renderLayout();
    holdTheNextRead();
    mocks.readChatRooms.mockResolvedValueOnce(loaded([charlie]));
    await goLive();
    await goLive();

    await act(async () => answer.resolve(loaded([alpha, bravo, charlie])));

    expect(roomNames()).toEqual(["Charlie"]);
  });

  it("says nothing when an older read of the list fails after a newer one answered", async () => {
    renderLayout();
    holdTheNextRead();
    await goLive();
    await goLive();

    await act(async () => answer.resolve({ kind: "failed" }));

    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("keeps the message an event brought when the new chat's answer comes after it", () => {
    renderLayout();

    emit(sent(foxtrot, text("f2", "foxtrot news", 0)));
    mocks.createdRoom.current = foxtrot;
    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));

    expect(roomNames()).toEqual(["Foxtrot", "Alpha", "Bravo", "Charlie"]);
    expect(roomButton("Foxtrot")).toHaveTextContent("foxtrot news");
  });

  it("catches the open chat up without waiting for the list", async () => {
    await openRoom("r-alpha");
    mocks.readChatMessages.mockResolvedValue(
      loaded([text("a1", "alpha hello"), text("a2", "missed", 0)]),
    );

    await goLive();

    expect(await screen.findByText("missed", { selector: "li" })).toBeInTheDocument();
  });

  it("reads a chat once when it is opened after a reconnect", async () => {
    renderLayout();
    await goLive();

    await act(async () => fireEvent.click(roomButton("Bravo")));

    expect(mocks.readChatRoom).toHaveBeenCalledTimes(1);
    expect(mocks.readChatMessages).toHaveBeenCalledTimes(1);
  });

  it("does not say that there are no chats while there are more", () => {
    renderLayout({ rooms: [], hasMore: true });

    expect(screen.queryByText("No conversations yet.")).not.toBeInTheDocument();
  });
});

describe("ChatLayout reconnect paging", () => {
  it("pages from where the reconnected list ends", async () => {
    renderLayout({ rooms: [alpha, bravo] });
    mocks.readChatRooms
      .mockResolvedValueOnce(loaded([charlie], true))
      .mockResolvedValueOnce(loaded([foxtrot]));

    await goLive();
    await reachTheEnd();

    expect(mocks.readChatRooms.mock.calls).toEqual([[{}], [{ after: "next-cursor" }]]);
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

    emit(edited({ ...text("b1", "bravo edited"), updatedDate: new Date().toISOString() }, bravo));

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
    renderLayout({ roomInAddress: "r-bravo" });
    await screen.findByText("bravo hello", { selector: "li" });

    fireEvent.click(roomButton("Alpha"));

    expect(await screen.findByText("alpha hello", { selector: "li" })).toBeInTheDocument();
    expect(screen.queryByText("bravo hello", { selector: "li" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "alpha" })).toBeInTheDocument();
  });

  it("shows a sent message in the thread at once, and in the list when its event arrives", async () => {
    const reply = {
      ...text("a2", "my reply", 0),
      user: { ...me, firstName: null, lastName: null },
    };
    mocks.sendMessage.mockResolvedValue(workedWith(reply));
    const thread = await openRoom("r-alpha");

    typeMessage("my reply");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await within(thread).findByText("my reply")).toBeInTheDocument();
    expect(roomButton("Alpha")).toHaveTextContent("alpha hello");

    emit(sent(alpha, reply));
    expect(within(thread).getAllByText("my reply")).toHaveLength(1);
    expect(roomButton("Alpha")).toHaveTextContent("my reply");
  });

  it("does not take a reply picked in one room to another", async () => {
    mocks.sendMessage.mockReset().mockResolvedValue(workedWith(text("a2", "hi alpha", 0)));
    const thread = await openRoom("r-bravo");
    fireEvent.click(within(thread).getByRole("button", { name: "Reply b1" }));

    fireEvent.click(roomButton("Alpha"));
    await screen.findByText("alpha hello", { selector: "li" });
    await untilEffectsRan();
    typeMessage("hi alpha");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledTimes(1));
    expect(mocks.sendMessage.mock.lastCall![1]).toEqual({
      textMessage: { chatRoomId: "r-alpha", content: "hi alpha", requestId: expect.any(String) },
    });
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

    emit(edited({ ...text("b1", ""), content: null, deletedDate: new Date().toISOString() }, bravo));

    expect(within(thread).getByText(/\(deleted\)/)).toBeInTheDocument();
    expect(within(thread).queryByText(/\(editing\)/)).not.toBeInTheDocument();
    expect(mocks.toastAdd).toHaveBeenCalledWith({
      title: "This message changed, so your edit wasn't saved.",
      type: "info",
    });
  });

  it("marks the reply being written when its message comes back as deleted", async () => {
    const thread = await openRoom("r-bravo");
    fireEvent.click(within(thread).getByRole("button", { name: "Reply b1" }));
    const input = screen
      .getByPlaceholderText("Type a message…")
      .closest<HTMLElement>("[data-slot='message-input']")!;
    expect(within(input).getByText("bravo hello")).toBeInTheDocument();

    emit(edited({ ...text("b1", ""), content: null, deletedDate: "2026-01-02T00:00:00Z" }, bravo));

    expect(within(input).getByText("This message was deleted")).toBeInTheDocument();
  });

  it("stops listening for chat events when the conversation unmounts", async () => {
    const unsubscribe = vi.fn();
    const subscribeToEvents = vi.fn(() => unsubscribe);
    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
        <ConversationView
          id="conversation"
          roomId="r-alpha"
          currentUserId={me.id}
          unsent={createUnsentByRoom()}
          onBack={vi.fn()}
          onLeft={vi.fn()}
          subscribeToEvents={subscribeToEvents}
          onGone={vi.fn()}
          onReadAgain={vi.fn()}
          reading={0}
          listRead={{ isReading: false, failure: null }}
        />
      </NextIntlClientProvider>,
    );
    await screen.findByRole("list", { name: "Thread" });
    expect(subscribeToEvents).toHaveBeenCalledTimes(1);

    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("ChatLayout what was not sent", () => {
  function field() {
    return screen.getByRole("textbox", { name: "" });
  }

  function press(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
  }

  async function pick(name: string) {
    await act(async () => fireEvent.click(roomButton(name)));
  }

  async function goBack() {
    press("Back");
    await waitFor(() =>
      expect(screen.queryByRole("list", { name: "Thread" })).not.toBeInTheDocument(),
    );
  }

  async function backAndOpen(name: string) {
    await goBack();
    await pick(name);
  }

  function choosePhoto() {
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], "photo.jpg", { type: "image/jpeg" })] },
    });
  }

  function holdSending() {
    const answer = Promise.withResolvers<ReturnType<typeof workedWith>>();
    mocks.sendMessage.mockReturnValue(answer.promise);
    return answer;
  }

  function holdUpload() {
    const upload = Promise.withResolvers<{ success: boolean }>();
    mocks.requestChatMediaUpload.mockResolvedValue({
      kind: "worked",
      data: { uploadUrl: "https://s3.example.com/put", uploadHeaders: [], resourceId: "res-1" },
    });
    mocks.uploadToS3.mockReturnValue(upload.promise);
    return upload;
  }

  async function confirmDelete() {
    const question = await screen.findByRole("alertdialog");
    await act(async () =>
      fireEvent.click(within(question).getByRole("button", { name: "Delete" })),
    );
  }

  beforeEach(() => {
    mocks.toastAdd.mockReset();
    mocks.sendMessage.mockReset();
    mocks.editMessage.mockReset();
    mocks.deleteMessage.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
  });

  it("keeps what was typed when the chat is left and opened again", async () => {
    await openRoom("r-alpha");
    typeMessage("half a thought");

    await backAndOpen("Alpha");
    expect(field()).toHaveValue("half a thought");

    await pick("Bravo");
    await pick("Alpha");
    expect(field()).toHaveValue("half a thought");
  });

  it("keeps each chat's text apart", async () => {
    await openRoom("r-alpha");
    typeMessage("for alpha");
    await pick("Bravo");
    expect(field()).toHaveValue("");
    typeMessage("for bravo");

    await pick("Alpha");
    expect(field()).toHaveValue("for alpha");
    await pick("Bravo");
    expect(field()).toHaveValue("for bravo");
  });

  it("keeps the reply being written, and marks its message when it is deleted meanwhile", async () => {
    await openRoom("r-bravo");
    press("Reply b1");

    await backAndOpen("Bravo");
    expect(screen.getByRole("button", { name: "Remove reply" })).toBeInTheDocument();

    await goBack();
    emit(edited({ ...text("b1", ""), content: null, deletedDate: "2026-01-02T00:00:00Z" }, bravo));
    await pick("Bravo");
    expect(screen.getByText("This message was deleted")).toBeInTheDocument();
  });

  it("keeps a chosen photo with its caption, and can show it again", async () => {
    await openRoom("r-alpha");
    choosePhoto();
    fireEvent.change(field(), { target: { value: "Our new court" } });

    await backAndOpen("Alpha");

    expect(screen.getByPlaceholderText("Add a caption…")).toHaveValue("Our new court");
    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
  });

  it("keeps an edit in progress", async () => {
    await openRoom("r-alpha");
    press("Edit a1");
    fireEvent.change(screen.getByLabelText("Edited text"), { target: { value: "better words" } });

    await backAndOpen("Alpha");

    expect(screen.getByLabelText("Edited text")).toHaveValue("better words");
  });

  it("keeps an edit when the chat could not be loaded until the connection came back", async () => {
    await openRoom("r-alpha");
    press("Edit a1");
    fireEvent.change(screen.getByLabelText("Edited text"), { target: { value: "better words" } });
    press("Back");
    mocks.readChatMessages.mockResolvedValueOnce({ kind: "failed" });
    await pick("Alpha");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();

    await goLive();

    expect(screen.getByLabelText("Edited text")).toHaveValue("better words");
    expect(mocks.toastAdd).not.toHaveBeenCalled();
  });

  it.each([
    { answer: workedWith(text("a1", "my edit")), isKept: false },
    { answer: { kind: "failed" }, isKept: true },
  ])("after leaving while an edit is saved, keeps it only if that fails: $isKept", async (saving) => {
    const answer = Promise.withResolvers<typeof saving.answer>();
    mocks.editMessage.mockReturnValue(answer.promise);
    await openRoom("r-alpha");
    press("Edit a1");
    press("Save a1");
    press("Back");
    await act(async () => answer.resolve(saving.answer));

    await pick("Alpha");

    expect(screen.queryAllByLabelText("Edited text")).toHaveLength(saving.isKept ? 1 : 0);
  });

  it("goes on with an edit begun while another was being saved", async () => {
    const saved = Promise.withResolvers<ReturnType<typeof workedWith>>();
    mocks.editMessage.mockReturnValue(saved.promise);
    mocks.readChatMessages.mockResolvedValueOnce(
      loaded([text("a1", "alpha hello"), text("a2", "alpha again")]),
    );
    const thread = await openRoom("r-alpha");
    press("Edit a1");
    press("Save a1");
    press("Edit a2");

    await act(async () => saved.resolve(workedWith(text("a1", "my edit"))));

    expect(within(thread).getByText(/alpha again.*\(editing\)/)).toBeInTheDocument();
  });

  it("gives back what was being sent when no answer comes after the chat was left, and sends it as the same message", async () => {
    const answer = holdSending();
    await openRoom("r-alpha");
    press("Reply a1");
    typeMessage("see you at six");
    press("Send");
    press("Back");
    await act(async () => answer.reject(new Error("offline")));
    expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith(somethingWentWrong);

    await pick("Alpha");
    expect(field()).toHaveValue("see you at six");
    expect(field()).toBeEnabled();

    await act(async () => press("Send"));
    const [first, second] = mocks.sendMessage.mock.calls.map(([, input]) => input);
    expect(first).toEqual({
      textMessage: {
        chatRoomId: "r-alpha",
        content: "see you at six",
        replyToId: "a1",
        requestId: expect.any(String),
      },
    });
    expect(second).toEqual(first);
  });

  it("goes on sending a photo while another chat is open, and says when that fails", async () => {
    const upload = holdUpload();
    mocks.sendMessage.mockImplementation(unreachable);
    await openRoom("r-alpha");
    choosePhoto();
    await act(async () => press("Send"));

    await pick("Bravo");
    expect(mocks.sendMessage).not.toHaveBeenCalled();
    await act(async () => upload.resolve({ success: true }));

    expect(mocks.sendMessage).toHaveBeenCalledOnce();
    expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith(somethingWentWrong);
    await pick("Alpha");
    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("deletes a message while a photo is still being uploaded", async () => {
    holdUpload();
    mocks.deleteMessage.mockResolvedValue({ kind: "worked", data: {} });
    await openRoom("r-alpha");
    choosePhoto();
    await act(async () => press("Send"));

    press("Delete a1");
    await confirmDelete();

    expect(within(thread()).getByText(/\(deleted\)/)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps an edit open and working when no answer comes to saving it", async () => {
    mocks.editMessage
      .mockImplementationOnce(unreachable)
      .mockResolvedValueOnce(workedWith(text("a1", "my edit")));
    await openRoom("r-alpha");
    press("Edit a1");

    await act(async () => press("Save a1"));
    expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith(somethingWentWrong);
    expect(screen.getByLabelText("Edited text")).toBeInTheDocument();

    await act(async () => press("Save a1"));
    expect(within(thread()).getByText("my edit")).toBeInTheDocument();
    expect(screen.queryByLabelText("Edited text")).not.toBeInTheDocument();
  });

  it("keeps the question open and working when no answer comes to deleting", async () => {
    mocks.deleteMessage
      .mockImplementationOnce(unreachable)
      .mockResolvedValueOnce({ kind: "worked", data: {} });
    await openRoom("r-alpha");
    press("Delete a1");

    await confirmDelete();
    expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith(somethingWentWrong);

    await confirmDelete();
    expect(within(thread()).getByText(/\(deleted\)/)).toBeInTheDocument();
  });

  it("keeps the question open, with the focus in it, while a message is being deleted", async () => {
    const answer = Promise.withResolvers<{ kind: "worked"; data: object }>();
    mocks.deleteMessage.mockReturnValue(answer.promise);
    await openRoom("r-alpha");
    press("Delete a1");
    const question = await screen.findByRole("alertdialog");
    const confirm = within(question).getByRole("button", { name: "Delete" });
    confirm.focus();
    fireEvent.click(confirm);
    await waitFor(() => expect(confirm).toHaveAttribute("aria-disabled", "true"));

    expect(confirm).toHaveFocus();
    fireEvent.keyDown(confirm, { key: "Escape" });
    expect(question).toBeInTheDocument();

    await act(async () => answer.resolve({ kind: "worked", data: {} }));
    await waitFor(() => expect(question).not.toBeInTheDocument());
  });

  it("closes the question when deleting is refused", async () => {
    mocks.deleteMessage.mockResolvedValue(refused);
    await openRoom("r-alpha");
    press("Delete a1");

    await confirmDelete();

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it.each([
    { what: "saving an edit", answer: mocks.editMessage, act: async () => press("Save a1") },
    {
      what: "deleting",
      answer: mocks.deleteMessage,
      act: async () => {
        press("Delete a1");
        await confirmDelete();
      },
    },
  ])("reads the chat again when $what is refused", async ({ answer, act: send }) => {
    answer.mockResolvedValue(refused);
    await openRoom("r-alpha");
    mocks.readChatMessages.mockResolvedValueOnce(loaded([text("a1", "alpha now")]));

    await act(send);

    expect(screen.getByText(/alpha now/, { selector: "li" })).toBeInTheDocument();
    expect(mocks.toastAdd).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
  });

  it("keeps a refused text to read, and offers no reply, where nothing can be sent any more", async () => {
    mocks.sendMessage.mockResolvedValue(refused);
    await openRoom("r-alpha");
    expect(screen.getByRole("button", { name: "Reply a1" })).toBeInTheDocument();
    typeMessage("see you at six");
    mocks.readChatRoom.mockResolvedValueOnce(
      answered({ ...detailRoom("r-alpha", "Alpha"), canSendMessage: false }),
    );

    await act(async () => press("Send"));

    expect(screen.getByRole("textbox", { name: "Unsent message" })).toHaveValue("see you at six");
    expect(screen.queryByRole("button", { name: "Reply a1" })).not.toBeInTheDocument();
  });

  it("a sending that worked leaves nothing behind", async () => {
    const answer = holdSending();
    await openRoom("r-alpha");
    press("Reply a1");
    typeMessage("see you at six");
    press("Send");
    press("Back");
    await act(async () => answer.resolve(workedWith(text("a2", "see you at six"))));

    await pick("Alpha");

    expect(field()).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Remove reply" })).not.toBeInTheDocument();
  });

  it("can't send a message again while it is still being sent", async () => {
    const answer = holdSending();
    await openRoom("r-alpha");
    typeMessage("see you at six");
    press("Send");

    await backAndOpen("Alpha");
    expect(field()).toHaveValue("see you at six");
    expect(field()).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("aria-disabled", "true");

    await act(async () => answer.resolve(workedWith(text("a2", "see you at six"))));
    expect(field()).toHaveValue("");
    expect(field()).not.toHaveAttribute("readonly");
  });

  it("forgets a chat's text when the person is no longer in it", async () => {
    await openRoom("r-alpha");
    typeMessage("half a thought");
    press("Back");

    emit(memberRemoved(alpha, me));
    emit(memberAdded(alpha, me));
    await pick("Alpha");

    expect(field()).toHaveValue("");
  });

  it("forgets a chat's text when the chat turns out to be gone", async () => {
    await openRoom("r-alpha");
    typeMessage("half a thought");
    mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });
    await goLive();
    expect(screen.getByText("Conversation not found")).toBeInTheDocument();

    await emitAndRead(memberAdded(alpha, me));

    expect(field()).toHaveValue("");
  });
});

describe("ChatLayout address", () => {
  it("names the open chat in one entry after the list's, and goes back to the list's once it is closed", async () => {
    mocks.createdRoom.current = listRoom("r-echo", "Echo");
    window.history.pushState("the list's entry", "");
    renderLayout();
    const historyEntries = window.history.length;

    fireEvent.click(roomButton("Bravo"));
    expect(address()).toBe("/en/chat?room=r-bravo");

    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));
    expect(address()).toBe("/en/chat?room=r-echo");
    expect(window.history).toHaveLength(historyEntries + 1);

    emit(memberRemoved(mocks.createdRoom.current, me));
    await waitFor(() => expect(address()).toBe("/en/chat"));
    expect(window.history.state).toBe("the list's entry");
  });

  it("still goes back to the list's entry after the page was read again, which clears the entry's state", async () => {
    window.history.pushState("the list's entry", "");
    renderLayout();
    fireEvent.click(roomButton("Bravo"));
    window.history.replaceState(null, "", address());

    emit(memberRemoved(bravo, me));

    await waitFor(() => expect(window.history.state).toBe("the list's entry"));
    expect(address()).toBe("/en/chat");
  });

  it("goes back to the list's entry from a chat that was read again, left with Back and reopened with Forward", async () => {
    window.history.pushState("the list's entry", "");
    const { rerender } = renderLayout();
    fireEvent.click(roomButton("Bravo"));
    window.history.replaceState(null, "", address());
    rerender(chatLayout([alpha, bravo, charlie], false));

    act(() => window.history.back());
    await waitFor(() => expect(address()).toBe("/en/chat"));
    act(() => window.history.forward());
    await waitFor(() => expect(address()).toBe("/en/chat?room=r-bravo"));
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));

    await waitFor(() => expect(address()).toBe("/en/chat"));
    expect(window.history.state).toBe("the list's entry");
  });

  it("goes back one step when a chat is closed twice before the browser has gone back", async () => {
    const back = vi.spyOn(window.history, "back");
    window.history.pushState("the list's entry", "");
    renderLayout();
    fireEvent.click(roomButton("Bravo"));

    emit(memberRemoved(bravo, me));
    emit(memberRemoved(bravo, me));

    await waitFor(() => expect(window.history.state).toBe("the list's entry"));
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it("opens the chat of the address when the list does not have it", async () => {
    const thread = await openRoom("r-fox");

    expect(thread).toBeInTheDocument();
    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(address()).toBe("/en/chat?room=r-fox");
  });

  it("leaves the address of another page alone when leaving a chat finishes after Back", async () => {
    const leaving = Promise.withResolvers<void>();
    mocks.leaveChat.mockReturnValue(leaving.promise);
    renderLayout({ roomInAddress: "r-bravo" });
    fireEvent.click(await screen.findByRole("button", { name: "Members" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    window.history.replaceState(null, "", "/en/games?tab=mine");

    await act(async () => leaving.resolve());

    expect(address()).toBe("/en/games?tab=mine");
  });
});

describe("ChatLayout picking a chat while an event arrives", () => {
  it("shows a message for the picked chat once, in the thread and in the list", async () => {
    const news = text("b2", "bravo news", 0);
    const answer = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages.mockReturnValueOnce(answer.promise);
    renderLayout();

    fireEvent.click(roomButton("Bravo"));
    emit(sent(bravo, news));
    await act(async () => answer.resolve(loaded([text("b1", "bravo hello", 6), news])));

    const thread = screen.getByRole("list", { name: "Thread" });
    expect(within(thread).getAllByText("bravo news")).toHaveLength(1);
    expect(roomNames()).toEqual(["Bravo", "Alpha", "Charlie"]);
    expect(roomButton("Bravo")).toHaveTextContent("bravo news");
  });
});

describe("ChatLayout member panel", () => {
  const alice: ChatUser = { id: "3", displayName: "Alice" };

  const alphaRoom: ChatRoom = {
    ...withGuest(detailRoom("r-alpha", "alpha"), alice),
    __typename: "DirectMessageChatRoom",
  };
  const bravoRoom = withGuest({ ...detailRoom("r-bravo", "bravo"), canAddMember: true }, bob);

  function serveRooms(alphaAnswers: Promise<RoomAnswer>[] = []) {
    mocks.readChatRoom.mockImplementation(async ({ id }: { id: string }) => {
      if (id === "r-alpha") return alphaAnswers.shift() ?? answered(alphaRoom);
      return answered(id === "r-bravo" ? bravoRoom : detailRoom(id, id.replace("r-", "")));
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
    expect(panel).toHaveTextContent("can add");
    expect(within(panel).getByText("Bob")).toBeInTheDocument();
    expect(within(panel).queryByText("Alice")).not.toBeInTheDocument();
  }

  it("shows the picked room's members when the previous room answers last", async () => {
    const alphaAnswer = Promise.withResolvers<RoomAnswer>();
    serveRooms([alphaAnswer.promise]);
    renderLayout({ roomInAddress: "r-alpha" });

    await switchToBravo();
    await act(async () => alphaAnswer.resolve(answered(alphaRoom)));

    expectBravoPanel(openMembers());
  });

  it("stops reading the previous room when another is picked, and reports no error", async () => {
    let previousSignal: AbortSignal | undefined;
    mocks.readChatRoom.mockImplementation(({ id }: { id: string }, signal: AbortSignal) => {
      if (id !== "r-alpha") return Promise.resolve(answered(bravoRoom));
      previousSignal = signal;
      return untilAborted(signal);
    });
    renderLayout({ roomInAddress: "r-alpha" });

    await switchToBravo();

    expect(previousSignal?.aborted).toBe(true);
    expect(mocks.toastAdd).not.toHaveBeenCalled();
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
    const refresh = Promise.withResolvers<RoomAnswer>();
    serveRooms([Promise.resolve(answered(alphaRoom)), refresh.promise]);
    await openRoom("r-alpha");
    fireEvent.click(within(openMembers()).getByRole("button", { name: "Make Me owner" }));

    await switchToBravo();
    await act(async () => refresh.resolve(answered(alphaRoom)));

    expectBravoPanel(openMembers());
  });

  it("closes a chat the viewer left and takes it off the list without waiting for the event", async () => {
    await openRoom("r-bravo");
    const leave = within(openMembers()).getByRole("button", { name: "Leave" });

    await act(async () => fireEvent.click(leave));

    expect(roomNames()).toEqual(["Alpha", "Charlie"]);
    expect(screen.getByText("Select a conversation or start a new one")).toBeInTheDocument();
    expect(address()).toBe("/en/chat");
  });

  it("keeps the picked room open when leaving the previous one finishes after the switch", async () => {
    const leaving = Promise.withResolvers<void>();
    mocks.leaveChat.mockReturnValue(leaving.promise);
    await openRoom("r-alpha");
    fireEvent.click(within(openMembers()).getByRole("button", { name: "Leave" }));

    await switchToBravo();
    await act(async () => leaving.resolve());

    expect(roomNames()).toEqual(["Bravo", "Charlie"]);
    expect(address()).toBe("/en/chat?room=r-bravo");
    expectBravoPanel(openMembers());
  });

  it("applies a member change to the open room's panel without reading anything again", async () => {
    mocks.removeMember.mockResolvedValue({ success: true });
    await openRoom("r-bravo");
    const panel = openMembers();
    const reads = [mocks.readChatRoom, mocks.readChatMessages, mocks.readChatRooms];
    for (const read of reads) read.mockClear();

    fireEvent.click(within(panel).getByRole("button", { name: "Remove Bob" }));

    await waitFor(() => expect(within(panel).queryByText("Bob")).not.toBeInTheDocument());
    expect(within(panel).getByText("Me")).toBeInTheDocument();
    await untilEffectsRan();
    for (const read of reads) expect(read).not.toHaveBeenCalled();
  });

  it("asks the server, not the viewer's role, who may delete the others' messages", async () => {
    await openRoom("r-bravo");
    const panel = openMembers();
    const refresh = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockReturnValueOnce(refresh.promise);

    await act(async () =>
      fireEvent.click(within(panel).getByRole("button", { name: "Make Me owner" })),
    );
    expect(thread()).toHaveAttribute("data-can-moderate", "false");

    await act(async () => refresh.resolve(answered({ ...bravoRoom, canModerateMessages: true })));
    expect(thread()).toHaveAttribute("data-can-moderate", "true");
  });

  describe("somebody who joined and has no answers yet", () => {
    const aliceId = `m-${alice.id}`;
    const withAlice: ChatRoom = {
      ...bravoRoom,
      members: {
        ...bravoRoom.members,
        edges: [...bravoRoom.members.edges, { node: memberRow(aliceId, alice, true) }],
      },
    };

    async function openBravo(room: ChatRoom = bravoRoom) {
      mocks.readChatRoom.mockResolvedValue(answered(room));
      await openRoom("r-bravo");
      mocks.readChatRoom.mockClear().mockResolvedValue(answered(withAlice));
    }

    it("gets them when the viewer may add people and looks at the members", async () => {
      await openBravo();
      const panel = openMembers();

      await emitAndRead(memberAdded(bravo, alice));

      expect(within(panel).getAllByText("removable")).toHaveLength(1);
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(1);
    });

    it("gets them when the viewer opens the members later", async () => {
      await openBravo();

      await emitAndRead(memberAdded(bravo, alice));
      expect(mocks.readChatRoom).not.toHaveBeenCalled();

      const panel = openMembers();
      await waitFor(() => expect(within(panel).getByText("removable")).toBeInTheDocument());
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(1);
    });

    it("costs a viewer who may not add people no reading", async () => {
      await openBravo({ ...bravoRoom, canAddMember: false });
      const panel = openMembers();

      await emitAndRead(memberAdded(bravo, alice));

      expect(within(panel).getByText("Alice")).toBeInTheDocument();
      expect(mocks.readChatRoom).not.toHaveBeenCalled();
    });

    it.each([
      [
        "brings no reading when the viewer added them",
        { kind: "worked", data: { members: [memberRow(aliceId, alice, true)] } },
        0,
      ],
      ["is asked about when the viewer's own adding got no answer", { kind: "failed" }, 1],
    ])("%s", async (_, outcome, readings) => {
      const adding = Promise.withResolvers<typeof outcome>();
      mocks.addChatMembers.mockReturnValueOnce(adding.promise);
      await openBravo();
      const panel = openMembers();
      await act(async () =>
        fireEvent.click(within(panel).getByRole("button", { name: "Add somebody" })),
      );

      await emitAndRead(memberAdded(bravo, alice));
      expect(within(panel).getByText("Alice")).toBeInTheDocument();
      expect(mocks.readChatRoom).not.toHaveBeenCalled();
      await act(async () => adding.resolve(outcome));

      expect(within(panel).getAllByText("removable")).toHaveLength(1);
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(readings);
    });

    it("costs two readings when ten join one after another during the first", async () => {
      await openBravo();
      openMembers();
      const joined = Array.from({ length: 10 }, (_, i) => ({ id: `1${i}`, displayName: `New ${i}` }));
      const everybody = {
        ...bravoRoom,
        members: {
          ...bravoRoom.members,
          edges: joined.map((user) => ({ node: memberRow(`m-${user.id}`, user, true) })),
        },
      };
      const first = Promise.withResolvers<RoomAnswer>();
      mocks.readChatRoom.mockReturnValueOnce(first.promise).mockResolvedValue(answered(everybody));

      for (const user of joined) await emitAndRead(memberAdded(bravo, user));
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(1);
      await act(async () => first.resolve(answered(bravoRoom)));

      expect(mocks.readChatRoom).toHaveBeenCalledTimes(2);
      expect(screen.getAllByText("removable")).toHaveLength(10);
    });

    it("is not asked about again by itself after a reading that failed", async () => {
      await openBravo();
      openMembers();
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "failed" });

      await emitAndRead(memberAdded(bravo, alice));
      await untilEffectsRan();
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(1);

      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));
      expect(screen.getAllByText("removable")).toHaveLength(1);
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(2);
    });
  });

  it.each([
    ["a transfer", "Make Me owner"],
    ["a refused change", "Be refused"],
  ])("reads the room again once after %s", async (_, button) => {
    await openRoom("r-bravo");
    const panel = openMembers();
    mocks.readChatRoom.mockClear().mockResolvedValue(answered(withGuest(bravoRoom, alice)));

    fireEvent.click(within(panel).getByRole("button", { name: button }));

    expect(await within(panel).findByText("Alice")).toBeInTheDocument();
    expect(within(panel).getByText("Bob")).toBeInTheDocument();
    expect(mocks.readChatRoom).toHaveBeenCalledTimes(1);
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

  it("goes by the event's room id, not the room, to pick the open conversation's events", async () => {
    let listener!: (event: ChatRoomEvent) => void;
    render(
      <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
        <ConversationView
          id="conversation"
          roomId="r-bravo"
          currentUserId={me.id}
          unsent={createUnsentByRoom()}
          onBack={vi.fn()}
          onLeft={vi.fn()}
          subscribeToEvents={(next) => {
            listener = next;
            return vi.fn();
          }}
          onGone={vi.fn()}
          onReadAgain={vi.fn()}
          reading={0}
          listRead={{ isReading: false, failure: null }}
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
    const echoAnswer = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockReturnValue(echoAnswer.promise);
    mocks.createdRoom.current = listRoom("r-echo", "Echo");

    fireEvent.click(screen.getByRole("button", { name: "Finish creating" }));

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Member panel" })).not.toBeInTheDocument();

    await act(async () => echoAnswer.resolve(answered(detailRoom("r-echo", "echo"))));

    expect(screen.getByRole("heading", { level: 2, name: "echo" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Member panel" })).not.toBeInTheDocument();
  });
});

describe("ChatLayout conversation answers out of order", () => {
  const old = text("a1", "alpha hello", 60);
  const missed = text("a2", "alpha missed", 1);
  const opened = detailRoom("r-alpha", "alpha");
  const withBob = withGuest(opened, bob);
  const liveEdit = edited({
    ...old,
    content: "live edit",
    updatedDate: new Date().toISOString(),
  });

  function withOlder(messages: ChatMessageFragment[]): MessagesAnswer {
    return answered({
      ...page(messages),
      pageInfo: { hasPreviousPage: true, startCursor: "older" },
    });
  }

  function click(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
  }

  beforeEach(() => {
    mocks.removeMember.mockResolvedValue({ success: true });
  });

  it("keeps a missed message when the first load answers after a reconnect", async () => {
    const firstLoad = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages
      .mockReturnValueOnce(firstLoad.promise)
      .mockResolvedValueOnce(withOlder([old, missed]));
    renderLayout({ roomInAddress: "r-alpha" });

    await goLive();
    await act(async () => firstLoad.resolve(loaded([old])));

    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("leaves out a late first load that may not reach up to the reconnect's page", async () => {
    const firstLoad = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages
      .mockReturnValueOnce(firstLoad.promise)
      .mockResolvedValueOnce(withOlder([missed]));
    renderLayout({ roomInAddress: "r-alpha" });

    await goLive();
    await act(async () => firstLoad.resolve(loaded([old])));

    expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("shows the reconnect's answer without waiting for the first load", async () => {
    mocks.readChatMessages
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce(loaded([old, missed]));
    renderLayout({ roomInAddress: "r-alpha" });

    await goLive();

    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
  });

  it("reports nothing when the first load fails after a reconnect has answered", async () => {
    const firstLoad = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockReturnValueOnce(firstLoad.promise).mockResolvedValueOnce(answered(opened));
    renderLayout({ roomInAddress: "r-alpha" });

    await goLive();
    await act(async () => firstLoad.resolve({ kind: "failed" }));

    expect(thread()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("shows the first load when the reconnect's read failed", async () => {
    const firstRoom = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockReturnValueOnce(firstRoom.promise).mockResolvedValueOnce({ kind: "failed" });
    mocks.readChatMessages.mockResolvedValueOnce(loaded([old])).mockResolvedValueOnce({ kind: "failed" });
    renderLayout({ roomInAddress: "r-alpha" });

    await goLive();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    await act(async () => firstRoom.resolve(answered(opened)));

    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
  });

  it("does not bring a removed member back when an earlier refresh answers late", async () => {
    const refresh = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom
      .mockResolvedValueOnce(answered(withBob))
      .mockReturnValueOnce(refresh.promise);
    await openRoom("r-alpha");
    click("Members");
    click("Make Me owner");

    await act(async () => click("Remove Bob"));
    await act(async () => refresh.resolve(answered(withBob)));

    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
  });

  it("does not bring a removed member back when a reconnect that began earlier answers late", async () => {
    const reconnected = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom
      .mockResolvedValueOnce(answered(withBob))
      .mockReturnValueOnce(reconnected.promise);
    await openRoom("r-alpha");
    click("Members");
    await goLive();

    await act(async () => click("Remove Bob"));
    await act(async () => reconnected.resolve(answered(withBob)));

    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
  });

  it("keeps the newest of two refreshes that answer in reverse order", async () => {
    const canAdd = { ...withBob, canAddMember: true };
    const earlier = Promise.withResolvers<RoomAnswer>();
    const later = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom
      .mockResolvedValueOnce(answered(withBob))
      .mockReturnValueOnce(earlier.promise)
      .mockReturnValueOnce(later.promise);
    await openRoom("r-alpha");
    click("Members");
    click("Make Me owner");
    click("Make Bob owner");

    await act(async () => later.resolve(answered(canAdd)));
    await act(async () => earlier.resolve(answered(withBob)));

    expect(screen.getByText("can add")).toBeInTheDocument();
  });

  it("drops an older page that answers after a reconnect left a gap", async () => {
    const older = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages
      .mockResolvedValueOnce(withOlder([old]))
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(withOlder([missed]));
    await openRoom("r-alpha");
    click("Load older");

    await goLive();
    await act(async () => older.resolve(loaded([text("a0", "alpha oldest", 90)])));

    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
    expect(within(thread()).queryByText("alpha oldest")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("cancels an older page quietly when a reconnect leaves a gap", async () => {
    mocks.readChatMessages
      .mockResolvedValueOnce(withOlder([old]))
      .mockImplementationOnce((_: object, signal: AbortSignal) => untilAborted(signal))
      .mockResolvedValueOnce(withOlder([missed]))
      .mockResolvedValueOnce(loaded([text("a1", "alpha between", 30)]));
    await openRoom("r-alpha");
    click("Load older");

    await goLive();
    await act(async () => click("Load older"));

    expect(within(thread()).getByText("alpha between")).toBeInTheDocument();
  });

  it("keeps an older page that answers after a reconnect without a gap", async () => {
    const older = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages
      .mockResolvedValueOnce(withOlder([old]))
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(withOlder([old, missed]));
    await openRoom("r-alpha");
    click("Load older");
    expect(mocks.readChatMessages).toHaveBeenLastCalledWith(
      { chatRoomId: "r-alpha", before: "older" },
      expect.anything(),
    );

    await goLive();
    await act(async () => older.resolve(loaded([text("a0", "alpha oldest", 90)])));

    expect(within(thread()).getByText("alpha oldest")).toBeInTheDocument();
    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
  });

  it.each(["failed", "signIn"] as const)(
    "keeps the failure of an older page (%s) until one has loaded",
    async (kind) => {
      const retried = Promise.withResolvers<MessagesAnswer>();
      mocks.readChatMessages
        .mockResolvedValueOnce(withOlder([old]))
        .mockResolvedValueOnce({ kind })
        .mockReturnValueOnce(retried.promise);
      await openRoom("r-alpha");

      await act(async () => click("Load older"));
      expect(screen.getByText(`older: ${kind}`)).toBeInTheDocument();

      click("Load older");
      expect(screen.getByText(`older: ${kind}`)).toBeInTheDocument();

      await act(async () => retried.resolve(loaded([text("a0", "alpha oldest", 90)])));
      expect(within(thread()).getByText("alpha oldest")).toBeInTheDocument();
      expect(screen.queryByText(`older: ${kind}`)).not.toBeInTheDocument();
    },
  );

  it("asks for one older page at a time", async () => {
    mocks.readChatMessages
      .mockResolvedValueOnce(withOlder([old]))
      .mockReturnValueOnce(new Promise(() => {}));
    await openRoom("r-alpha");

    click("Load older");
    click("Load older");

    expect(mocks.readChatMessages).toHaveBeenCalledTimes(2);
  });

  it("forgets the failure of an older page when a reconnect leaves a gap", async () => {
    mocks.readChatMessages
      .mockResolvedValueOnce(withOlder([old]))
      .mockResolvedValueOnce({ kind: "failed" })
      .mockImplementationOnce((_: object, signal: AbortSignal) => untilAborted(signal))
      .mockResolvedValueOnce(withOlder([missed]));
    await openRoom("r-alpha");
    await act(async () => click("Load older"));
    click("Load older");

    await goLive();

    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
    expect(screen.queryByText("older: failed")).not.toBeInTheDocument();
  });

  it("cancels the reads of a reconnect when the room is left", async () => {
    await openRoom("r-alpha");
    const signals: (AbortSignal | undefined)[] = [];
    function hold(signal?: AbortSignal) {
      signals.push(signal);
      return untilAborted(signal);
    }
    mocks.readChatRoom.mockImplementationOnce((_: object, signal?: AbortSignal) => hold(signal));
    mocks.readChatMessages.mockImplementationOnce((_: object, signal?: AbortSignal) =>
      hold(signal),
    );
    await goLive();

    await act(async () => fireEvent.click(roomButton("Bravo")));

    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true]);
  });

  it("says nothing when a room that was left turns out not to exist", async () => {
    const leftRoom = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockReturnValueOnce(leftRoom.promise);
    renderLayout({ roomInAddress: "r-alpha" });
    fireEvent.click(roomButton("Bravo"));
    await screen.findByText("bravo hello", { selector: "li" });

    await act(async () => leftRoom.resolve({ kind: "notFound" }));

    expect(screen.queryByText("Conversation not found")).not.toBeInTheDocument();
    expect(within(thread()).getByText("bravo hello")).toBeInTheDocument();
  });

  it("keeps saying it is loading while React runs the effects twice", async () => {
    const secondRun = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom
      .mockImplementationOnce((_: object, signal: AbortSignal) => untilAborted(signal))
      .mockReturnValueOnce(secondRun.promise);
    renderLayout({ roomInAddress: "r-alpha", wrapper: StrictMode });
    await act(async () => {});

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByText("Conversation not found")).not.toBeInTheDocument();

    await act(async () => secondRun.resolve(answered(opened)));

    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
  });

  describe("a reconnect that read the thread before a change and answers after it", () => {
    let messagesAnswer: PromiseWithResolvers<MessagesAnswer>;

    async function openAndReconnect() {
      messagesAnswer = Promise.withResolvers();
      mocks.readChatMessages
        .mockResolvedValueOnce(loaded([old]))
        .mockReturnValueOnce(messagesAnswer.promise);
      await openRoom("r-alpha");
      await goLive();
    }

    it("keeps an edit that was just saved", async () => {
      mocks.editMessage.mockResolvedValue(
        workedWith({ ...old, content: "my edit", updatedDate: "2020-01-01T00:00:00Z" }),
      );
      await openAndReconnect();

      await act(async () => click("Save a1"));
      await act(async () => messagesAnswer.resolve(loaded([old])));

      expect(within(thread()).getByText("my edit")).toBeInTheDocument();
    });

    it("keeps a delete that was just made", async () => {
      mocks.deleteMessage.mockResolvedValue({ kind: "worked", data: {} });
      await openAndReconnect();
      click("Delete a1");

      await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Delete" })));
      await act(async () => messagesAnswer.resolve(loaded([old])));

      expect(within(thread()).getByText(/\(deleted\)/)).toBeInTheDocument();
    });

    it("keeps an edit that arrived live", async () => {
      await openAndReconnect();

      emit(liveEdit);
      await act(async () => messagesAnswer.resolve(loaded([old])));

      expect(within(thread()).getByText("live edit")).toBeInTheDocument();
    });

    it("does not interrupt the editing of a message that is newer than its answer", async () => {
      await openAndReconnect();
      emit(liveEdit);
      click("Edit a1");

      await act(async () => messagesAnswer.resolve(loaded([old])));

      expect(within(thread()).getByText(/\(editing\)/)).toBeInTheDocument();
    });

    it("goes on editing a message sent meanwhile when the answer leaves a gap", async () => {
      await openAndReconnect();
      emit(sent(alpha, text("a9", "my news", 0)));
      click("Edit a9");

      await act(async () => messagesAnswer.resolve(loaded([missed])));

      expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
      expect(within(thread()).getByText(/my news.*\(editing\)/)).toBeInTheDocument();
      expect(mocks.toastAdd).not.toHaveBeenCalled();
    });

    it("ends the editing of a message that was changed meanwhile", async () => {
      await openAndReconnect();
      click("Edit a1");

      await act(async () =>
        messagesAnswer.resolve(
          loaded([{ ...old, content: "changed", updatedDate: "2026-01-02T00:00:00Z" }]),
        ),
      );

      expect(within(thread()).getByText("changed")).toBeInTheDocument();
      expect(within(thread()).queryByText(/\(editing\)/)).not.toBeInTheDocument();
    });

    it("ends the editing of a message that the gap removes", async () => {
      await openAndReconnect();
      click("Edit a1");

      await act(async () => messagesAnswer.resolve(loaded([missed])));

      expect(within(thread()).queryByText(/\(editing\)/)).not.toBeInTheDocument();
      expect(mocks.toastAdd).toHaveBeenCalledTimes(1);
    });

    it("sees the gap behind a message that arrived before a second reconnect", async () => {
      await openAndReconnect();
      emit(sent(alpha, text("a9", "live news", 0)));
      mocks.readChatMessages.mockResolvedValueOnce(loaded([missed]));

      await goLive();

      expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
      expect(within(thread()).getByText("live news")).toBeInTheDocument();
    });

    it("sees the gap behind a message sent meanwhile", async () => {
      mocks.sendMessage.mockResolvedValue(workedWith(text("a9", "my news", 0)));
      await openAndReconnect();

      typeMessage("my news");
      await act(async () => click("Send"));
      await act(async () => messagesAnswer.resolve(withOlder([missed])));

      expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
      expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
      expect(within(thread()).getByText("my news")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
    });
  });

  it("sees the gap behind a message sent while the connection was lost", async () => {
    const mine = text("a9", "my news", 0);
    mocks.sendMessage.mockResolvedValue(workedWith(mine));
    mocks.readChatMessages
      .mockResolvedValueOnce(loaded([old]))
      .mockResolvedValueOnce(withOlder([missed, mine]));
    await openRoom("r-alpha");
    typeMessage("my news");
    await act(async () => click("Send"));

    await goLive();

    expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
    expect(within(thread()).getByText("my news")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("sees the gap in a chat that was empty when it was opened", async () => {
    mocks.readChatMessages
      .mockResolvedValueOnce(loaded([]))
      .mockResolvedValueOnce(withOlder([missed]));
    await openRoom("r-alpha");

    await goLive();

    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("sees the gap after the first message of a chat, sent while the connection was lost", async () => {
    const mine = text("a0", "my news", 90);
    mocks.sendMessage.mockResolvedValue(workedWith(mine));
    mocks.readChatMessages
      .mockResolvedValueOnce(loaded([]))
      .mockResolvedValueOnce(withOlder([missed]));
    await openRoom("r-alpha");
    typeMessage("my news");
    await act(async () => click("Send"));

    await goLive();

    expect(within(thread()).queryByText("my news")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("keeps the thread when the newest page is all one's own messages and nothing was missed", async () => {
    const mine = text("a9", "my news", 0);
    mocks.sendMessage.mockResolvedValue(workedWith(mine));
    mocks.readChatMessages
      .mockResolvedValueOnce(loaded([old]))
      .mockResolvedValueOnce(withOlder([mine]));
    await openRoom("r-alpha");
    typeMessage("my news");
    emit(sent(alpha, mine));
    await act(async () => click("Send"));

    await goLive();

    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
    expect(within(thread()).getByText("my news")).toBeInTheDocument();
  });

  it("sees the gap behind a message that arrived between two reads that overlap", async () => {
    const first = Promise.withResolvers<MessagesAnswer>();
    const second = Promise.withResolvers<MessagesAnswer>();
    const news = text("a9", "live news", 0);
    mocks.readChatMessages
      .mockResolvedValueOnce(loaded([old]))
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    await openRoom("r-alpha");
    await goLive();
    emit(sent(alpha, news));
    await goLive();

    await act(async () => first.resolve(loaded([old])));
    emit(sent(alpha, text("a10", "more news", 0)));
    await act(async () => second.resolve(withOlder([missed, news])));

    expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
  });

  it("applies an edit that arrives while the first load is under way", async () => {
    const firstLoad = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages.mockReturnValueOnce(firstLoad.promise);
    renderLayout({ roomInAddress: "r-alpha" });

    emit(liveEdit);
    await act(async () => firstLoad.resolve(loaded([old])));

    expect(within(thread()).getByText("live edit")).toBeInTheDocument();
  });

  it("does not show an edited message that the thread has not reached yet", async () => {
    await openRoom("r-alpha");

    emit(edited(text("a0", "edited long ago", 90)));

    expect(within(thread()).queryByText("edited long ago")).not.toBeInTheDocument();
  });

  it("keeps a message that arrived before the late first load", async () => {
    const firstLoad = Promise.withResolvers<MessagesAnswer>();
    mocks.readChatMessages.mockReturnValueOnce(firstLoad.promise).mockResolvedValueOnce({ kind: "failed" });
    renderLayout({ roomInAddress: "r-alpha" });
    await goLive();

    emit(sent(alpha, missed));
    await act(async () => firstLoad.resolve(loaded([old])));

    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
  });

  it("keeps a member who joins while the room is read again after a transfer", async () => {
    const carol: ChatUser = { id: "5", displayName: "Carol" };
    const refresh = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockResolvedValueOnce(answered(withBob)).mockReturnValueOnce(refresh.promise);
    await openRoom("r-alpha");
    click("Members");
    await act(async () => click("Make Bob owner"));

    emit(memberAdded(alpha, carol));
    await act(async () => refresh.resolve(answered(withBob)));

    expect(screen.getByText("Carol")).toBeInTheDocument();
  });

  it("keeps out a member who leaves while the first load is under way", async () => {
    const firstRoom = Promise.withResolvers<RoomAnswer>();
    mocks.readChatRoom.mockReturnValueOnce(firstRoom.promise);
    renderLayout({ roomInAddress: "r-alpha" });

    emit(memberRemoved(alpha, bob));
    await act(async () => firstRoom.resolve(answered(withBob)));
    click("Members");

    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
  });

  describe("a read of the conversation that is not loaded", () => {
    it("offers Try again when the messages fail, not an empty thread", async () => {
      mocks.readChatMessages
        .mockResolvedValueOnce({ kind: "failed" })
        .mockResolvedValueOnce(loaded([old]));
      renderLayout({ roomInAddress: "r-alpha" });
      const retry = await screen.findByRole("button", { name: "Try again" });
      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
      expect(screen.queryByRole("list", { name: "Thread" })).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Type a message…")).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 2, name: "alpha" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
      click("Members");
      expect(screen.getByRole("region", { name: "Member panel" })).toBeInTheDocument();

      await act(async () => fireEvent.click(retry));

      expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
      expect(mocks.readChatRoom).toHaveBeenCalledTimes(2);
      expect(mocks.toastAdd).not.toHaveBeenCalled();
    });

    it("keeps Try again in its place while it asks, and after another failure", async () => {
      const second = Promise.withResolvers<RoomAnswer>();
      mocks.readChatRoom
        .mockResolvedValueOnce({ kind: "failed" })
        .mockReturnValueOnce(second.promise);
      renderLayout({ roomInAddress: "r-alpha" });
      const retry = await screen.findByRole("button", { name: "Try again" });

      fireEvent.click(retry);
      expect(retry).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
      await act(async () => second.resolve({ kind: "failed" }));

      expect(retry).toHaveAttribute("aria-busy", "false");
      expect(retry).toBeInTheDocument();
    });

    it("asks to sign in when one of the two reads needs it", async () => {
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "failed" });
      mocks.readChatMessages.mockResolvedValueOnce({ kind: "signIn" });
      renderLayout({ roomInAddress: "r-alpha" });

      expect(await screen.findByText("Sign in, then try again.")).toBeInTheDocument();
    });

    it("says once that a chat is gone, without Try again", async () => {
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });
      mocks.readChatMessages.mockResolvedValueOnce({ kind: "notFound" });
      renderLayout({ roomInAddress: "r-alpha" });

      expect(await screen.findByText("Conversation not found")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
      expect(mocks.toastAdd).not.toHaveBeenCalled();
    });

    it("opens a chat again when the person is added back", async () => {
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });
      mocks.readChatMessages.mockResolvedValueOnce({ kind: "notFound" });
      renderLayout({ roomInAddress: "r-alpha" });
      await screen.findByText("Conversation not found");

      await emitAndRead(memberAdded(alpha, me));

      expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
      expect(screen.queryByText("Conversation not found")).not.toBeInTheDocument();
    });

    it("says not found when the room is gone after a reconnect", async () => {
      await openRoom("r-alpha");
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });

      await goLive();

      expect(screen.getByText("Conversation not found")).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "Thread" })).not.toBeInTheDocument();
    });

    it("says not found when the room is gone after a transfer", async () => {
      await openRoom("r-alpha");
      click("Members");
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });

      await act(async () => click("Make Me owner"));

      expect(screen.getByText("Conversation not found")).toBeInTheDocument();
    });

    it("does not close a chat that was read since when a not found comes late", async () => {
      const firstRoom = Promise.withResolvers<RoomAnswer>();
      mocks.readChatRoom.mockReturnValueOnce(firstRoom.promise);
      renderLayout({ roomInAddress: "r-alpha" });
      await goLive();

      await act(async () => firstRoom.resolve({ kind: "notFound" }));

      expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
      expect(screen.queryByText("Conversation not found")).not.toBeInTheDocument();
    });

    it.each([
      ["the first event of a subscription", goLive],
      [
        "a transfer",
        async () => {
          click("Members");
          await act(async () => click("Make Me owner"));
        },
      ],
    ])("takes a chat off the list when it turns out to be gone after %s", async (_what, readIt) => {
      await openRoom("r-alpha");
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });

      await readIt();

      expect(roomNames()).toEqual(["Bravo", "Charlie"]);
      expect(screen.getByText("Conversation not found")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    });

    it("a chat that is back after 'not found' starts from its new page", async () => {
      mocks.readChatMessages.mockResolvedValueOnce(loaded([old]));
      await openRoom("r-alpha");
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });
      await goLive();
      mocks.readChatMessages.mockResolvedValueOnce(withOlder([text("a0", "edited since", 90), missed]));

      await emitAndRead(memberAdded(alpha, me));

      expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
      expect(within(thread()).queryByText("alpha hello")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Load older" })).toBeInTheDocument();
      expect(roomNames()).toContain("Alpha");
    });

    it("offers Try again when a chat that is back can't be loaded", async () => {
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });
      await openGone();
      mocks.readChatRoom.mockResolvedValueOnce({ kind: "failed" });

      await emitAndRead(memberAdded(alpha, me));

      expect(screen.queryByText("Conversation not found")).not.toBeInTheDocument();
      await act(async () => click("Try again"));
      expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
    });

    it("keeps the text when a not found comes while the chat is already read again", async () => {
      await openRoom("r-alpha");
      typeMessage("half a thought");
      const early = Promise.withResolvers<RoomAnswer>();
      const late = Promise.withResolvers<RoomAnswer>();
      mocks.readChatRoom.mockReturnValueOnce(early.promise).mockReturnValueOnce(late.promise);
      await goLive();
      await goLive();

      await act(async () => early.resolve({ kind: "notFound" }));
      await act(async () => late.resolve(answered(opened)));

      expect(screen.getByPlaceholderText("Type a message…")).toHaveValue("half a thought");
    });

    it("added back during the very first reading, the chat opens", async () => {
      const firstRoom = Promise.withResolvers<RoomAnswer>();
      mocks.readChatRoom.mockReturnValueOnce(firstRoom.promise);
      renderLayout({ roomInAddress: "r-alpha" });

      emit(memberAdded(alpha, me));
      await act(async () => firstRoom.resolve({ kind: "notFound" }));

      expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
      expect(roomNames()).toContain("Alpha");
    });

    it.each([
      ["stays open", [memberAdded(alpha, me)]],
      ["stays on the list", [memberRemoved(alpha, me), memberAdded(alpha, me)]],
    ])("added back before a transfer learns that it is gone, the chat %s", async (_what, events) => {
      await openRoom("r-alpha");
      click("Members");
      const late = Promise.withResolvers<RoomAnswer>();
      mocks.readChatRoom.mockReturnValueOnce(late.promise);
      await act(async () => click("Make Me owner"));

      events.forEach(emit);
      await act(async () => late.resolve({ kind: "notFound" }));

      expect(roomNames()).toContain("Alpha");
      expect(screen.queryByText("Conversation not found")).not.toBeInTheDocument();
    });

    async function openGone() {
      renderLayout({ roomInAddress: "r-alpha" });
      await screen.findByText("Conversation not found");
    }
  });
});

describe("ChatLayout when live updates start", () => {
  const missed = text("a2", "alpha missed", 1);
  const news = text("a3", "alpha news", 0);
  const threadWithMissed = () => loaded([text("a1", "alpha hello"), missed]);

  function retryButtons() {
    return screen.queryAllByRole("button", { name: "Try again" });
  }

  function marked() {
    return mocks.markChatRoomRead.mock.calls.map(([, { messageId }]) => messageId);
  }

  function failTheNextRead() {
    mocks.readChatRooms.mockResolvedValueOnce({ kind: "failed" });
    mocks.readChatRoom.mockResolvedValueOnce({ kind: "failed" });
    mocks.readChatMessages.mockResolvedValueOnce({ kind: "failed" });
  }

  beforeEach(() => {
    mocks.toastAdd.mockReset();
    mocks.markChatRoomRead.mockReset().mockResolvedValue({
      kind: "worked",
      data: { __typename: "ReadChatRoomResponse" },
    });
  });

  it("reads the list and the open chat at every first event, the very first included", async () => {
    await openRoom("r-alpha");
    expect(mocks.readChatRooms).not.toHaveBeenCalled();
    mocks.readChatRooms.mockResolvedValueOnce(loaded([alpha, unread(foxtrot)]));
    mocks.readChatMessages.mockResolvedValueOnce(threadWithMissed());

    await goLive();
    expect(roomNames()).toEqual(["Alpha", "Foxtrot"]);
    expect(roomsWithADot()).toEqual(["Foxtrot"]);
    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();

    mocks.readChatRooms.mockResolvedValueOnce(loaded([alpha]));
    mocks.readChatMessages.mockResolvedValueOnce(loaded([missed, news]));
    await goLive();
    expect(roomNames()).toEqual(["Alpha"]);
    expect(within(thread()).getByText("alpha news")).toBeInTheDocument();
  });

  it("keeps what is shown and offers Try again when that fails, and marks nothing until it worked", async () => {
    await openRoom("r-alpha");
    failTheNextRead();
    mocks.markChatRoomRead.mockClear();

    await goLive();
    emit(sent(alpha, news));

    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(retryButtons()).toHaveLength(1);
    expect(mocks.toastAdd).not.toHaveBeenCalled();
    expect(marked()).toEqual([]);

    mocks.readChatMessages.mockResolvedValueOnce(loaded([text("a1", "alpha hello"), missed, news]));
    await act(async () => fireEvent.click(retryButtons()[0]));

    expect(retryButtons()).toHaveLength(0);
    expect(within(thread()).getByText("alpha missed")).toBeInTheDocument();
    expect(marked()).toEqual(["a3"]);
  });

  it.each([
    ["with no chat open", null],
    ["beside a chat that was read", "r-alpha"],
  ])("offers Try again when only the list can't be read, %s", async (_where, roomInAddress) => {
    renderLayout({ roomInAddress });
    await untilEffectsRan();
    mocks.readChatRooms.mockResolvedValueOnce({ kind: "failed" });
    await goLive();
    expect(roomNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(retryButtons()).toHaveLength(1);

    mocks.readChatRooms.mockResolvedValueOnce(loaded([bravo]));
    await act(async () => fireEvent.click(retryButtons()[0]));

    expect(roomNames()).toEqual(["Bravo"]);
    expect(retryButtons()).toHaveLength(0);
  });

  it("offers one Try again for the list and a chat that never loaded, which reads both", async () => {
    mocks.readChatRoom.mockResolvedValueOnce({ kind: "failed" });
    renderLayout({ roomInAddress: "r-alpha" });
    await untilEffectsRan();
    failTheNextRead();
    await goLive();
    expect(retryButtons()).toHaveLength(1);

    mocks.readChatRooms.mockResolvedValueOnce(loaded([alpha]));
    await act(async () => fireEvent.click(retryButtons()[0]));

    expect(retryButtons()).toHaveLength(0);
    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
    expect(roomNames()).toEqual(["Alpha"]);
  });

  it("reads the list as well after a refused photo", async () => {
    mocks.requestChatMediaUpload.mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
    await openRoom("r-alpha");
    mocks.readChatRooms.mockResolvedValueOnce(loaded([bravo]));
    mocks.readChatRoom.mockResolvedValueOnce({ kind: "notFound" });

    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], "photo.jpg", { type: "image/jpeg" })] },
    });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));

    expect(roomNames()).toEqual(["Bravo"]);
    expect(screen.getByText("Conversation not found")).toBeInTheDocument();
  });

  it("brings the reply being written up to date", async () => {
    await openRoom("r-bravo");
    fireEvent.click(screen.getByRole("button", { name: "Reply b1" }));
    mocks.readChatMessages.mockResolvedValueOnce(
      loaded([{ ...text("b1", ""), content: null, deletedDate: "2026-01-02T00:00:00Z" }]),
    );

    await goLive();

    expect(screen.getByText("This message was deleted")).toBeInTheDocument();
  });

  it.each([
    ["its live event", (saved: ChatMessageFragment) => emitAndRead(edited(saved))],
    [
      "a reading",
      (saved: ChatMessageFragment) => {
        mocks.readChatMessages.mockResolvedValueOnce(loaded([saved]));
        return goLive();
      },
    ],
  ])("says nothing when %s brings one's own edit before the answer to saving it", async (_what, bring) => {
    mocks.editMessage.mockReturnValue(new Promise(() => {}));
    await openRoom("r-alpha");
    fireEvent.click(screen.getByRole("button", { name: "Edit a1" }));
    fireEvent.change(screen.getByLabelText("Edited text"), { target: { value: "my edit " } });
    fireEvent.click(screen.getByRole("button", { name: "Save a1" }));

    await bring({ ...text("a1", "my edit"), updatedDate: new Date().toISOString() });

    expect(within(thread()).getByText("my edit")).toBeInTheDocument();
    expect(screen.queryByLabelText("Edited text")).not.toBeInTheDocument();
    expect(mocks.toastAdd).not.toHaveBeenCalled();
  });

  it("says when live updates have stopped", async () => {
    await openRoom("r-alpha");
    expect(screen.queryByText("Live updates have stopped")).not.toBeInTheDocument();

    report({ status: "stopped", reason: "other" });

    expect(screen.getByText("Live updates have stopped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(within(thread()).getByText("alpha hello")).toBeInTheDocument();
  });

  it("asks a signed-out person to sign in, and does not try again by itself", () => {
    vi.useFakeTimers();
    mocks.subscribeLive.mockClear();
    renderLayout();

    report({ status: "stopped", reason: "signIn" });
    act(() => vi.advanceTimersByTime(10 * 60_000));
    vi.useRealTimers();

    expect(screen.getByText("Sign in to see live updates")).toBeInTheDocument();
    expect(mocks.subscribeLive).toHaveBeenCalledTimes(1);
  });

  it("ends the subscription with the page", () => {
    const end = vi.fn();
    mocks.subscribeLive.mockReturnValue(end);
    const { unmount } = renderLayout();
    expect(end).not.toHaveBeenCalled();

    unmount();

    expect(end).toHaveBeenCalledOnce();
  });
});
