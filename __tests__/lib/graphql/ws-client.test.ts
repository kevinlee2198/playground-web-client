import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readLiveToken } from "@/lib/graphql/live-token";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";

vi.mock("@/lib/graphql/live-token", () => ({ readLiveToken: vi.fn() }));

let closeDelay = 0;
const sent: { type: string; payload?: unknown }[] = [];

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = FakeWebSocket.OPEN;
  onopen?: () => void;
  onclose?: (event: { code: number; reason: string }) => void;

  constructor() {
    queueMicrotask(() => this.onopen?.());
  }

  send(message: string) {
    sent.push(JSON.parse(message));
  }

  close(code: number, reason: string) {
    this.readyState = FakeWebSocket.CLOSING;
    setTimeout(() => {
      this.readyState = FakeWebSocket.CLOSED;
      this.onclose?.({ code, reason });
    }, closeDelay);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  vi.stubGlobal("WebSocket", FakeWebSocket);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "debug").mockImplementation(() => {});
});

afterEach(() => {
  disposeGraphQLWsClient();
  sent.length = 0;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([0, 500, 1500])("connects again, and only with a token, when the token call failed and the socket takes %i ms to close", async (delay) => {
  closeDelay = delay;
  vi.mocked(readLiveToken)
    .mockRejectedValueOnce(new Error("Keycloak is unavailable"))
    .mockResolvedValue({ token: "token", expiresAt: null, subject: "person" });
  const error = vi.fn();
  getGraphQLWsClient("person").subscribe(
    { query: "subscription{gameEvents{id}}" },
    { next: vi.fn(), error, complete: vi.fn() },
  );

  await vi.advanceTimersByTimeAsync(500);
  expect(readLiveToken).toHaveBeenCalledOnce();
  expect(sent).toEqual([]);

  await vi.advanceTimersByTimeAsync(5000);
  expect(sent).toEqual([
    { type: "connection_init", payload: { Authorization: "Bearer token" } },
  ]);
  expect(error).not.toHaveBeenCalled();
});

it("connects again when the server could not be reached", async () => {
  const { server, FakeWebSocket } = createFakeSocketServer();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  vi.mocked(readLiveToken).mockResolvedValue({ token: "token", expiresAt: null, subject: "person" });
  server.isReachable = false;
  const error = vi.fn();
  getGraphQLWsClient("person").subscribe(
    { query: "subscription{gameEvents{id}}" },
    { next: vi.fn(), error, complete: vi.fn() },
  );
  await vi.advanceTimersByTimeAsync(500);
  expect(server.connections).toHaveLength(1);

  server.isReachable = true;
  await vi.advanceTimersByTimeAsync(5000);

  expect(server.last().subscriptions).toHaveLength(1);
  expect(error).not.toHaveBeenCalled();
});
