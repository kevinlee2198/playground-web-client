import type { Client } from "graphql-ws";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveToken } from "@/lib/graphql/live-token";
import { type LiveState, subscribeLive } from "@/lib/graphql/subscribe-live";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";

const { readLiveToken } = vi.hoisted(() => ({
  readLiveToken: vi.fn<() => Promise<LiveToken | null>>(),
}));
vi.mock("@/lib/graphql/live-token", () => ({ readLiveToken }));

const DOCUMENT = "subscription ScoreChanged($id: ID!) { score(id: $id) }" as unknown as TypedDocument<
  { score: number },
  { id: string }
>;
const TOKEN: LiveToken = { token: "token", expiresAt: null, subject: "person" };
const FIRST_MESSAGE = { data: { score: 0 } };
const MINUTE = 60_000;

let server: ReturnType<typeof createFakeSocketServer>["server"];
let client: Client;

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function watch() {
  const states: string[] = [];
  const next = vi.fn();
  const stop = subscribeLive(client, DOCUMENT, { id: "1" }, {
    next,
    onState: (state: LiveState) =>
      states.push(state.status === "stopped" ? `stopped: ${state.reason}` : state.status),
  });
  return { states, next, stop };
}

function subscribeBeside() {
  vi.mocked(Math.random).mockReturnValueOnce(0.5);
  client.subscribe(
    { query: "subscription NotificationEvents { notificationEvents { id } }" },
    { next: () => {}, error: () => {}, complete: () => {} },
  );
}

function ownSubscriptions(): string[] {
  return server.connections.flatMap(({ queries }) => queries.filter((query) => query === DOCUMENT));
}

function waitsInSeconds(): number[] {
  const { subscribedAt } = server;
  return subscribedAt.slice(1).map((at, i) => Math.round((at - subscribedAt[i]) / 100) / 10);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
  server.onSubscribe = () => server.next(FIRST_MESSAGE);
  readLiveToken.mockReset().mockResolvedValue(TOKEN);
  vi.stubGlobal("WebSocket", fake.FakeWebSocket);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "debug").mockImplementation(() => {});
  vi.spyOn(Math, "random").mockReturnValue(0);
  client = getGraphQLWsClient("person");
});

afterEach(() => {
  disposeGraphQLWsClient();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the state", () => {
  it("is connecting until its first event, and live from it", async () => {
    server.onSubscribe = () => {};
    const { states, next } = watch();
    await pass(10);
    expect(server.subscribedAt).toHaveLength(1);
    expect(states).toEqual(["connecting"]);

    server.next({ data: { score: 3 } });

    expect(states).toEqual(["connecting", "live"]);
    expect(next).toHaveBeenCalledExactlyOnceWith({ data: { score: 3 } });
  });

  it("is not live at once on an open socket", async () => {
    subscribeBeside();
    await pass(10);

    const { states } = watch();
    expect(states).toEqual(["connecting"]);
    await pass(10);

    expect(states).toEqual(["connecting", "live"]);
    expect(server.connections).toHaveLength(1);
  });

  it("after a closed socket it stays retrying until the new subscription's first event", async () => {
    const { states } = watch();
    await pass(10);
    server.onSubscribe = () => {};

    server.last().drop();
    await pass(1100);
    expect(server.last().subscriptions).toHaveLength(1);
    expect(states).toEqual(["connecting", "live", "retrying"]);

    server.next(FIRST_MESSAGE);
    expect(states).toEqual(["connecting", "live", "retrying", "live"]);
  });

  it("is retrying when the first connection fails", async () => {
    server.isReachable = false;

    const { states } = watch();
    await pass(10);

    expect(states).toEqual(["connecting", "retrying"]);
  });
});

describe("the wait for the first event", () => {
  it("without a first event within ten seconds it subscribes again, and leaves the old one", async () => {
    server.onSubscribe = () => {};
    const { states } = watch();
    await pass(9_900);
    expect(states).toEqual(["connecting"]);

    await pass(200);
    expect(states).toEqual(["connecting", "retrying"]);
    expect(server.connections[0].ended).toEqual(server.connections[0].subscriptions);

    server.onSubscribe = () => server.next(FIRST_MESSAGE);
    await pass(1_000);
    expect(server.subscribedAt).toHaveLength(2);
    expect(states).toEqual(["connecting", "retrying", "live"]);
  });

  it("counts the ten seconds from the connection, not from a slow attempt to connect", async () => {
    server.onSubscribe = () => {};
    readLiveToken.mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve(TOKEN), 12_000)),
    );
    const { states } = watch();

    await pass(21_900);
    expect(states).toEqual(["connecting"]);
    expect(server.subscribedAt).toHaveLength(1);

    await pass(200);
    expect(states).toEqual(["connecting", "retrying"]);
  });

  it("is over when the connection closes, which counts as no loss", async () => {
    server.onSubscribe = () => {};
    watch();
    await pass(5_000);
    server.opensAfterMs = 20_000;
    server.last().drop();
    server.onSubscribe = () => server.next(FIRST_MESSAGE);
    await pass(21_100);
    expect(server.subscribedAt).toHaveLength(2);

    server.opensAfterMs = 0;
    server.error("UNAVAILABLE");
    await pass(1_100);

    expect(server.subscribedAt).toHaveLength(3);
  });

  it("a socket that comes back while it waits to try again starts no second subscription", async () => {
    subscribeBeside();
    await pass(10);
    server.onSubscribe = () => server.error("UNAVAILABLE");
    watch();
    await pass(15_100);
    expect(ownSubscriptions()).toHaveLength(5);

    server.onSubscribe = () => server.next(FIRST_MESSAGE);
    server.last().drop();
    await pass(12_000);
    expect(server.last().subscriptions).toHaveLength(1);
    await pass(MINUTE);

    expect(server.connections).toHaveLength(2);
    expect(ownSubscriptions()).toHaveLength(6);
  });

  it("starts anew with a new connection, also when the broken one has not closed yet", async () => {
    server.onSubscribe = () => {};
    const { states } = watch();
    await pass(5_000);
    server.closesAfterMs = 30_000;
    server.next(undefined);
    server.onSubscribe = () => server.next(FIRST_MESSAGE);

    await pass(10_000);

    expect(server.connections).toHaveLength(2);
    expect(states).toEqual(["connecting", "live"]);
  });

  it("a late end of a subscription it has left changes nothing", async () => {
    subscribeBeside();
    server.onSubscribe = () => {};
    const { states } = watch();
    await pass(10);
    const completeFirst = server.complete;
    await pass(10_000);
    expect(states).toEqual(["connecting", "retrying"]);

    completeFirst();
    server.onSubscribe = () => server.next(FIRST_MESSAGE);
    await pass(1_100);

    expect(states).toEqual(["connecting", "retrying", "live"]);
  });
});

describe("an event with errors", () => {
  const withErrors = (classification: string) => ({
    data: { score: null },
    errors: [{ message: "Refused", extensions: { classification } }],
  });

  it.each(["UNAVAILABLE", "FORBIDDEN"])(
    "does not pass on an event with errors, and subscribes again, when it is %s",
    async (classification) => {
      server.onSubscribe = () => server.next(withErrors(classification));
      const { states, next } = watch();
      await pass(10);
      expect(states).toEqual(["connecting", "retrying"]);

      server.onSubscribe = () => server.next(FIRST_MESSAGE);
      await pass(1_100);

      expect(states).toEqual(["connecting", "retrying", "live"]);
      expect(next).toHaveBeenCalledExactlyOnceWith(FIRST_MESSAGE);
      expect(server.subscribedAt).toHaveLength(2);
    },
  );

  it("stops after ten more subscriptions when every event has errors", async () => {
    server.onSubscribe = () => server.next(withErrors("INTERNAL_ERROR"));
    const { states, next } = watch();

    await pass(10 * MINUTE);

    expect(server.subscribedAt).toHaveLength(11);
    expect(states).toEqual(["connecting", "retrying", "stopped: other"]);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("a connection without a token", () => {
  beforeEach(() => {
    readLiveToken.mockResolvedValue(null);
  });

  it("a signed-in page without a token stops with sign in, and sends no subscription", async () => {
    const { states } = watch();

    await pass(MINUTE);

    expect(states).toEqual(["connecting", "stopped: signIn"]);
    expect(server.connections).toHaveLength(1);
    expect(server.subscribedAt).toHaveLength(0);
  });

  it("a signed-in page that joins an open socket without a token stops with sign in", async () => {
    subscribeBeside();
    await pass(10);

    const { states } = watch();
    await pass(10);

    expect(states).toEqual(["connecting", "stopped: signIn"]);
    expect(ownSubscriptions()).toHaveLength(0);
  });

  it("an answer that comes after its connection has closed says nothing about the next one", async () => {
    readLiveToken
      .mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve(null), 5_000)))
      .mockResolvedValue(TOKEN);
    subscribeBeside();
    await pass(500);
    server.last().drop();
    await pass(6_000);

    const { states } = watch();
    await pass(10);

    expect(states).toEqual(["connecting", "live"]);
  });

  it("a signed-in page that joins while the connection is down goes by the next one", async () => {
    readLiveToken.mockResolvedValueOnce(null).mockResolvedValue(TOKEN);
    subscribeBeside();
    await pass(10);
    server.last().drop();
    await pass(10);

    const { states } = watch();
    await pass(1_100);

    expect(states).toEqual(["connecting", "live"]);
  });

  it("a visitor without a token goes on", async () => {
    client = getGraphQLWsClient(null);
    const { states } = watch();

    await pass(10);

    expect(states).toEqual(["connecting", "live"]);
  });
});

describe("an error that ends the subscription", () => {
  it.each([
    ["FORBIDDEN", "stopped: refused"],
    ["BAD_REQUEST", "stopped: other"],
    ["UNAUTHORIZED", "stopped: signIn"],
  ])("stops for good when it is %s", async (classification, expected) => {
    const { states } = watch();
    await pass(10);

    server.error(classification);
    await pass(10 * MINUTE);

    expect(states).toEqual(["connecting", "live", expected]);
    expect(server.subscribedAt).toHaveLength(1);
  });

  it.each(["UNAVAILABLE", "INTERNAL_ERROR", "SOMETHING_NEW"])(
    "leads to a new subscription when it is %s",
    async (classification) => {
      const { states } = watch();
      await pass(10);

      server.error(classification);
      await pass(1100);

      expect(states).toEqual(["connecting", "live", "retrying", "live"]);
      expect(server.subscribedAt).toHaveLength(2);
    },
  );

  it("is retried after a close the client does not repair", async () => {
    const { states } = watch();
    await pass(10);

    server.last().drop(4500);
    await pass(1100);

    expect(states).toEqual(["connecting", "live", "retrying", "live"]);
  });

  it("is retried with growing waits, ten times, and then no more", async () => {
    server.onSubscribe = () => server.error("UNAVAILABLE");
    const { states } = watch();

    await pass(10 * MINUTE);

    expect(waitsInSeconds()).toEqual([1, 2, 4, 8, 16, 30, 30, 30, 30, 30]);
    expect(states).toEqual(["connecting", "retrying", "stopped: other"]);
  });

  it("is retried after up to half as long again", async () => {
    vi.mocked(Math.random).mockReturnValue(0.999);
    server.onSubscribe = () => server.error("UNAVAILABLE");
    watch();

    await pass(10 * MINUTE);

    expect(waitsInSeconds()).toEqual([1.5, 3, 6, 12, 24, 45, 45, 45, 45, 45]);
  });

  it("stays retrying until the new subscription brings something", async () => {
    subscribeBeside();
    const { states } = watch();
    await pass(10);
    server.onSubscribe = () => {};
    server.error("UNAVAILABLE");

    await pass(5_000);
    expect(ownSubscriptions()).toHaveLength(2);
    expect(server.connections).toHaveLength(1);
    expect(states).toEqual(["connecting", "live", "retrying"]);

    server.next(FIRST_MESSAGE);
    expect(states).toEqual(["connecting", "live", "retrying", "live"]);
  });
});

describe("the count of retries", () => {
  async function failOnce() {
    watch();
    await pass(10);
    server.error("UNAVAILABLE");
    await pass(1100);
  }

  it("goes on after a message, when the subscription was live for less than a minute", async () => {
    await failOnce();
    await pass(MINUTE - 5_000);

    server.error("UNAVAILABLE");
    await pass(1_500);
    expect(server.subscribedAt).toHaveLength(2);
    await pass(1_000);
    expect(server.subscribedAt).toHaveLength(3);
  });

  it("starts again after a minute of live", async () => {
    await failOnce();
    await pass(MINUTE);

    server.error("UNAVAILABLE");
    await pass(1_100);

    expect(server.subscribedAt).toHaveLength(3);
  });

  it("does not add up two half minutes with a lost connection between them", async () => {
    await failOnce();
    await pass(30_000);
    server.last().drop();
    await pass(40_000);

    server.error("UNAVAILABLE");
    await pass(1_500);
    expect(server.subscribedAt).toHaveLength(3);
    await pass(1_000);
    expect(server.subscribedAt).toHaveLength(4);
  });
});

describe("the end", () => {
  it("by complete is final and asks for nothing", async () => {
    const { states } = watch();
    await pass(10);

    server.complete();
    await pass(10 * MINUTE);

    expect(states).toEqual(["connecting", "live", "stopped: other"]);
    expect(server.subscribedAt).toHaveLength(1);
  });

  it("by leaving releases the subscription and reports nothing more", async () => {
    const { states, stop } = watch();
    await pass(10);

    stop();
    await pass(10);

    expect(server.last().ended).toEqual(server.last().subscriptions);
    expect(server.last().closedByClient).toBe(1000);
    expect(states).toEqual(["connecting", "live"]);
  });

  it("by leaving before the first event subscribes no more", async () => {
    server.onSubscribe = () => {};
    const { states, stop } = watch();
    await pass(10);

    stop();
    await pass(MINUTE);

    expect(server.subscribedAt).toHaveLength(1);
    expect(states).toEqual(["connecting"]);
  });

  it("by leaving during a wait subscribes no more", async () => {
    const { stop } = watch();
    await pass(10);
    server.error("UNAVAILABLE");

    stop();
    await pass(10 * MINUTE);

    expect(server.subscribedAt).toHaveLength(1);
  });

  it("leaves no socket open after a close the client did not repair", async () => {
    const { stop } = watch();
    await pass(10);
    server.last().drop(4500);
    await pass(1100);

    stop();
    await pass(10);

    expect(server.connections).toHaveLength(2);
    expect(server.last().closedByClient).toBe(1000);
  });
});
