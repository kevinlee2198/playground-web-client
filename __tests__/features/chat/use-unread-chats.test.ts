import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";

const { readLiveToken, useSession } = vi.hoisted(() => ({
  readLiveToken: vi.fn(),
  useSession: vi.fn(),
}));
vi.mock("@/lib/graphql/live-token", () => ({ readLiveToken }));
vi.mock("@/lib/auth-client", () => ({ useSession }));

import type { UnreadChatsSubscription } from "@/features/chat/unread-chats.generated";
import { useUnreadChats } from "@/features/chat/use-unread-chats";
import { disposeGraphQLWsClient } from "@/lib/graphql/ws-client";

type ChatEvent = UnreadChatsSubscription["chatEvents"];

let server: ReturnType<typeof createFakeSocketServer>["server"];

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function started(unreadChatRoomCount: number): ChatEvent {
  return { __typename: "ChatEventsStartedEvent", unreadChatRoomCount };
}

function sent(chatRoomId: string, unreadChatRoomCount: number): ChatEvent {
  return { __typename: "ChatMessageSentEvent", chatRoomId, unreadChatRoomCount };
}

function read(unreadChatRoomCount: number): ChatEvent {
  return { __typename: "ChatRoomReadEvent", unreadChatRoomCount };
}

function receive(chatEvents: ChatEvent) {
  act(() => server.next({ data: { chatEvents } }));
}

function signInAs(subject: string, sessionId: string) {
  readLiveToken.mockResolvedValue({ token: subject, expiresAt: null, subject });
  useSession.mockReturnValue({ data: { subject, session: { id: sessionId } } });
}

function signOut() {
  readLiveToken.mockResolvedValue(null);
  useSession.mockReturnValue({ data: null });
}

async function watch(first: number) {
  server.onSubscribe = () => server.next({ data: { chatEvents: started(first) } });
  const view = renderHook(() => useUnreadChats());
  await pass(10);
  return view;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
  vi.stubGlobal("WebSocket", fake.FakeWebSocket);
  vi.spyOn(console, "debug").mockImplementation(() => {});
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  signInAs("first", "1");
});

afterEach(() => {
  disposeGraphQLWsClient();
  window.history.replaceState(null, "", "/");
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("has the number of the first event, and then of each later one", async () => {
  const { result } = await watch(3);
  expect(result.current).toBe(3);

  receive(sent("room", 4));
  expect(result.current).toBe(4);

  receive(read(0));
  expect(result.current).toBe(0);
});

it("leaves the number alone when a message arrives in the chat on the screen, until the chat is read", async () => {
  window.history.replaceState(null, "", "/en/chat?room=open");
  const { result } = await watch(1);

  receive(sent("open", 2));
  expect(result.current).toBe(1);

  receive(read(0));
  await pass(10_000);
  expect(result.current).toBe(0);
});

it("counts a message in the chat on the screen when the chat is not read soon", async () => {
  window.history.replaceState(null, "", "/en/chat?room=open");
  const { result } = await watch(0);

  receive(sent("open", 1));
  await pass(10_000);

  expect(result.current).toBe(1);
});

it("counts a message in another chat than the one on the screen", async () => {
  window.history.replaceState(null, "", "/en/chat?room=open");
  const { result } = await watch(0);

  receive(sent("other", 1));

  expect(result.current).toBe(1);
});

it("counts a message in the open chat while the tab is hidden", async () => {
  window.history.replaceState(null, "", "/en/chat?room=open");
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const { result } = await watch(0);

  receive(sent("open", 1));

  expect(result.current).toBe(1);
});

it("starts without a number for the next person in the same tab", async () => {
  const { result, rerender } = await watch(3);
  server.onSubscribe = () => {};

  signInAs("second", "2");
  rerender();
  expect(result.current).toBe(0);
  await pass(10);
  expect(result.current).toBe(0);
  expect(server.connections.map(({ authorization }) => authorization)).toEqual([
    "Bearer first",
    "Bearer second",
  ]);

  receive(started(5));
  expect(result.current).toBe(5);
});

it("does not count the last person's unread message for the next person", async () => {
  window.history.replaceState(null, "", "/en/chat?room=open");
  const { result, rerender } = await watch(0);
  receive(sent("open", 1));
  server.onSubscribe = () => server.next({ data: { chatEvents: started(5) } });

  signInAs("second", "2");
  rerender();
  await pass(10_000);

  expect(result.current).toBe(5);
});

it("has no number and no subscription once the person has signed out", async () => {
  const { result, rerender } = await watch(3);

  signOut();
  rerender();
  await pass(10);

  expect(result.current).toBe(0);
  expect(server.connections).toHaveLength(1);
  expect(server.last().closedByClient).not.toBeNull();
});

it("opens nothing for a visitor", async () => {
  signOut();

  const { result } = await watch(3);

  expect(result.current).toBe(0);
  expect(server.connections).toHaveLength(0);
});
