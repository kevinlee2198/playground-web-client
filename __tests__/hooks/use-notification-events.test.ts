import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFakeSocketServer } from "../helpers/fake-socket-server";

const { readLiveToken } = vi.hoisted(() => ({ readLiveToken: vi.fn() }));
vi.mock("@/lib/graphql/live-token", () => ({ readLiveToken }));

import { useNotificationEvents } from "@/hooks/use-notification-events";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";

const MINUTE = 60_000;
const STARTED = {
  __typename: "GameStartedNotification",
  id: "n1",
  isRead: false,
  createdDate: "2026-03-16T10:00:00Z",
  game: { id: "1", sportType: "BASKETBALL" },
};

let server: ReturnType<typeof createFakeSocketServer>["server"];

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function event(unreadCount: number, notification: object | null = null) {
  return { data: { notificationEvents: { unreadCount, notification } } };
}

function watch(signedIn = true) {
  const handlers = { onStart: vi.fn(), onUnreadCount: vi.fn(), onArrived: vi.fn() };
  const view = renderHook(
    ({ enabled }) =>
      useNotificationEvents({ enabled, person: enabled ? "person" : null, ...handlers }),
    { initialProps: { enabled: signedIn } },
  );
  return { ...view, ...handlers };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
  server.onSubscribe = () => server.next(event(3));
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

it("hands on the number of the first event and of each later one", async () => {
  const { onUnreadCount, onArrived } = watch();
  await pass(10);
  expect(onUnreadCount.mock.calls).toEqual([[3]]);

  act(() => server.next(event(0)));

  expect(onUnreadCount.mock.calls).toEqual([[3], [0]]);
  expect(onArrived).not.toHaveBeenCalled();
});

it("hands on the notification that arrived, with its number", async () => {
  const { onUnreadCount, onArrived } = watch();
  await pass(10);

  act(() => server.next(event(4, STARTED)));

  expect(onUnreadCount).toHaveBeenLastCalledWith(4);
  expect(onArrived).toHaveBeenCalledExactlyOnceWith(STARTED);
});

it("starts at the first event, not at later ones, and again after a lost connection", async () => {
  server.onSubscribe = () => {};
  const { onStart } = watch();
  await pass(10);
  expect(onStart).not.toHaveBeenCalled();

  act(() => server.next(event(3)));
  act(() => server.next(event(4, STARTED)));
  expect(onStart).toHaveBeenCalledTimes(1);

  server.onSubscribe = () => server.next(event(5));
  server.last().drop();
  await pass(2_000);
  expect(onStart).toHaveBeenCalledTimes(2);
});

it("starts again about a minute after live updates gave up, for as long as they keep failing", async () => {
  server.onSubscribe = () => server.error("INTERNAL_ERROR");
  const { onStart, onUnreadCount } = watch();
  await pass(20 * MINUTE);
  const waits = server.subscribedAt.slice(1).map((at, i) => at - server.subscribedAt[i]);
  const restarts = waits.filter((wait) => wait >= MINUTE);
  expect(restarts.length).toBeGreaterThan(1);
  expect(Math.max(...restarts)).toBeLessThan(MINUTE + 1_000);
  expect(onUnreadCount).not.toHaveBeenCalled();

  server.onSubscribe = () => server.next(event(7));
  await pass(2 * MINUTE);

  expect(onStart).toHaveBeenCalledOnce();
  expect(onUnreadCount.mock.calls).toEqual([[7]]);
});

it("does not start again when the person has to sign in", async () => {
  server.onSubscribe = () => server.error("UNAUTHORIZED");
  watch();

  await pass(10 * MINUTE);

  expect(server.subscribedAt).toHaveLength(1);
});

it.each([
  ["the page is left", ({ unmount }: ReturnType<typeof watch>) => unmount()],
  ["the person signs out", ({ rerender }: ReturnType<typeof watch>) => rerender({ enabled: false })],
])("does not start again when %s while it waits", async (_when, leave) => {
  server.onSubscribe = () => server.complete();
  const view = watch();
  await pass(10);
  expect(server.subscribedAt).toHaveLength(1);

  leave(view);
  await pass(10 * MINUTE);

  expect(server.subscribedAt).toHaveLength(1);
});

it("opens nothing for a visitor and ends the connection of the person before", async () => {
  const before = getGraphQLWsClient("person");

  const { onStart } = watch(false);
  await pass(10);

  expect(server.connections).toHaveLength(0);
  expect(onStart).not.toHaveBeenCalled();
  expect(getGraphQLWsClient("person")).not.toBe(before);
});
