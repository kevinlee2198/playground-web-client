import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";

const { readLiveToken } = vi.hoisted(() => ({ readLiveToken: vi.fn() }));
vi.mock("@/lib/graphql/live-token", () => ({ readLiveToken }));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: { subject: "person", session: { id: "1" } } }),
}));

import { NotificationEventsDocument } from "@/hooks/notification-events.generated";
import { useNotificationEvents } from "@/hooks/use-notification-events";
import { useUnreadChats } from "@/hooks/use-unread-chats";
import { stayLive } from "@/lib/graphql/stay-live";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";

const MINUTE = 60_000;
const NUMBER_OF_NOTIFICATIONS = { notificationEvents: { unreadCount: 7, notification: null } };
const NUMBER_OF_CHATS = {
  chatEvents: { __typename: "ChatEventsStartedEvent", unreadChatRoomCount: 7 },
};

let server: ReturnType<typeof createFakeSocketServer>["server"];

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function useBell() {
  useNotificationEvents({
    enabled: true,
    person: "person",
    onStart: () => {},
    onUnreadCount: () => {},
    onArrived: () => {},
  });
}

function watch() {
  const next = vi.fn();
  const onStart = vi.fn();
  const leave = stayLive(getGraphQLWsClient("person"), NotificationEventsDocument, {
    next,
    onStart,
  });
  return { next, onStart, leave };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
  vi.stubGlobal("WebSocket", fake.FakeWebSocket);
  readLiveToken.mockReset().mockResolvedValue({ token: "token", expiresAt: null, subject: "person" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "debug").mockImplementation(() => {});
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  disposeGraphQLWsClient();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([
  ["bell", useBell, NUMBER_OF_NOTIFICATIONS],
  ["Messages tab", useUnreadChats, NUMBER_OF_CHATS],
])("starts the %s again a minute after it stopped", async (_user, useLive, data) => {
  server.onSubscribe = () => server.complete();
  renderHook(() => useLive());
  await pass(MINUTE - 1_000);
  expect(server.subscribedAt).toHaveLength(1);

  server.onSubscribe = () => server.next({ data });
  await pass(2_000);

  expect(server.subscribedAt).toHaveLength(2);
});

it("starts again about a minute after live updates gave up, for as long as they keep failing", async () => {
  server.onSubscribe = () => server.error("INTERNAL_ERROR");
  const { next, onStart } = watch();
  await pass(20 * MINUTE);
  const waits = server.subscribedAt.slice(1).map((at, i) => at - server.subscribedAt[i]);
  const restarts = waits.filter((wait) => wait >= MINUTE);
  expect(restarts.length).toBeGreaterThan(1);
  expect(Math.max(...restarts)).toBeLessThan(MINUTE + 1_000);
  expect(next).not.toHaveBeenCalled();

  server.onSubscribe = () => server.next({ data: NUMBER_OF_NOTIFICATIONS });
  await pass(2 * MINUTE);

  expect(onStart).toHaveBeenCalledOnce();
  expect(next.mock.calls).toEqual([[NUMBER_OF_NOTIFICATIONS]]);
});

it("does not start again when the person has to sign in", async () => {
  server.onSubscribe = () => server.error("UNAUTHORIZED");
  watch();

  await pass(10 * MINUTE);

  expect(server.subscribedAt).toHaveLength(1);
});

it("does not start again when it is left while it waits", async () => {
  server.onSubscribe = () => server.complete();
  const { leave } = watch();
  await pass(10);
  expect(server.subscribedAt).toHaveLength(1);

  leave();
  await pass(10 * MINUTE);

  expect(server.subscribedAt).toHaveLength(1);
});
