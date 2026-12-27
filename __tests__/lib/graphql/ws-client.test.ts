import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type LiveToken, readLiveToken } from "@/lib/graphql/live-token";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";

vi.mock("@/lib/graphql/live-token", () => ({ readLiveToken: vi.fn() }));

const TOKEN: LiveToken = { token: "token", expiresAt: null, subject: "person" };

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

function connect() {
  const error = vi.fn();
  getGraphQLWsClient("person").subscribe(
    { query: "subscription{gameEvents{id}}" },
    { next: vi.fn(), error, complete: vi.fn() },
  );
  return error;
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
    .mockResolvedValue(TOKEN);
  const error = connect();

  await vi.advanceTimersByTimeAsync(500);
  expect(readLiveToken).toHaveBeenCalledOnce();
  expect(sent).toEqual([]);

  await vi.advanceTimersByTimeAsync(5000);
  expect(sent).toEqual([
    { type: "connection_init", payload: { Authorization: "Bearer token" } },
  ]);
  expect(error).not.toHaveBeenCalled();
});

describe("the connection", () => {
  let server: ReturnType<typeof createFakeSocketServer>["server"];

  beforeEach(() => {
    const fake = createFakeSocketServer();
    server = fake.server;
    vi.stubGlobal("WebSocket", fake.FakeWebSocket);
    vi.mocked(readLiveToken).mockResolvedValue(TOKEN);
  });

  it("connects again when the server could not be reached", async () => {
    server.isReachable = false;
    const error = connect();
    await vi.advanceTimersByTimeAsync(500);
    expect(server.connections).toHaveLength(1);

    server.isReachable = true;
    await vi.advanceTimersByTimeAsync(5000);

    expect(server.last().subscriptions).toHaveLength(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("waits up to half as long again before it connects anew", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    server.isReachable = false;
    connect();

    await vi.advanceTimersByTimeAsync(1_450);
    expect(server.connections).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(100);
    expect(server.connections).toHaveLength(2);
  });

  it("45 seconds without a message close the connection, and a new one follows", async () => {
    server.isSilent = true;
    const error = connect();
    await vi.advanceTimersByTimeAsync(44_900);
    expect(server.last().closedByClient).toBeNull();

    await vi.advanceTimersByTimeAsync(200);
    expect(server.last().closedByClient).toBe(4499);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(server.connections).toHaveLength(2);
    expect(server.last().subscriptions).toHaveLength(1);
    expect(error).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(46_000);
    expect(server.connections).toHaveLength(3);
  });

  it("45 seconds without an answer to the token call close the connection too", async () => {
    vi.mocked(readLiveToken).mockImplementationOnce(() => new Promise(() => {}));
    connect();

    await vi.advanceTimersByTimeAsync(47_000);

    expect(server.connections).toHaveLength(2);
    expect(server.last().subscriptions).toHaveLength(1);
  });

  it("the silence of a closed connection does not end the next attempt", async () => {
    connect();
    await vi.advanceTimersByTimeAsync(500);

    server.opensAfterMs = 60_000;
    server.last().drop();
    await vi.advanceTimersByTimeAsync(62_000);

    expect(server.connections).toHaveLength(2);
    expect(server.last().closedByClient).toBeNull();
    expect(server.last().subscriptions).toHaveLength(1);
  });

  it("a token call that fails after its connection has closed ends no other", async () => {
    vi.mocked(readLiveToken).mockImplementationOnce(
      () =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Keycloak is unavailable")), 5_000),
        ),
    );
    connect();
    await vi.advanceTimersByTimeAsync(500);
    server.last().drop();

    await vi.advanceTimersByTimeAsync(20_000);

    expect(server.connections).toHaveLength(2);
    expect(server.last().closedByClient).toBeNull();
  });

  it("live updates pause once in each token's life, and come back with a new token", async () => {
    const tokenLife = 5 * 60_000;
    const renewedInItsLast = 5_000;
    let issued = 0;
    let expiresAt = 0;
    vi.mocked(readLiveToken).mockImplementation(async () => {
      if (expiresAt - Date.now() < renewedInItsLast) {
        issued += 1;
        expiresAt = Date.now() + tokenLife;
      }
      return { token: `token ${issued}`, expiresAt, subject: "person" };
    });
    server.onSubscribe = () => {
      const { drop } = server.last();
      setTimeout(() => drop(4403), expiresAt - Date.now());
    };
    const error = connect();

    await vi.advanceTimersByTimeAsync(2.5 * tokenLife);

    expect(server.connections.map(({ authorization }) => authorization)).toEqual([
      "Bearer token 1",
      "Bearer token 2",
      "Bearer token 3",
    ]);
    expect(server.connections.map(({ closedByClient }) => closedByClient)).toEqual([
      null,
      null,
      null,
    ]);
    expect(error).not.toHaveBeenCalled();
  });

  it("pings keep the connection open", async () => {
    connect();

    await vi.advanceTimersByTimeAsync(5 * 60_000);

    expect(server.connections).toHaveLength(1);
    expect(server.last().closedByClient).toBeNull();
  });
});
