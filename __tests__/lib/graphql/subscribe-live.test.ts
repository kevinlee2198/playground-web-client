import type { Client } from "graphql-ws";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type LiveState, subscribeLive } from "@/lib/graphql/subscribe-live";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import { disposeGraphQLWsClient, getGraphQLWsClient } from "@/lib/graphql/ws-client";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";

vi.mock("@/lib/graphql/live-token", () => ({
  readLiveToken: async () => ({ token: "token", expiresAt: null, subject: "person" }),
}));

const DOCUMENT = "subscription ScoreChanged($id: ID!) { score(id: $id) }" as unknown as TypedDocument<
  { score: number },
  { id: string }
>;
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

function waitsInSeconds(): number[] {
  const { subscribedAt } = server;
  return subscribedAt.slice(1).map((at, i) => Math.round((at - subscribedAt[i]) / 100) / 10);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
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
  it("is connecting, then live once the socket is connected, and passes messages on", async () => {
    const { states, next } = watch();
    expect(states).toEqual(["connecting"]);

    await pass(10);
    server.next({ data: { score: 3 } });

    expect(states).toEqual(["connecting", "live"]);
    expect(next).toHaveBeenCalledWith({ data: { score: 3 } });
  });

  it("is live at once for a subscription that joins an open socket", async () => {
    watch();
    await pass(10);

    expect(watch().states).toEqual(["live"]);
    expect(server.connections).toHaveLength(1);
  });

  it("is not live at once when the socket has closed", async () => {
    watch();
    await pass(10);
    server.last().drop();

    expect(watch().states).toEqual(["connecting"]);
  });

  it("is retrying while the client repairs a lost connection by itself", async () => {
    const { states } = watch();
    await pass(10);

    server.last().drop();
    expect(states).toEqual(["connecting", "live", "retrying"]);
    await pass(1100);

    expect(states).toEqual(["connecting", "live", "retrying", "live"]);
    expect(server.last().subscriptions).toHaveLength(1);
  });

  it("is retrying when the first connection fails", async () => {
    server.isReachable = false;

    const { states } = watch();
    await pass(10);

    expect(states).toEqual(["connecting", "retrying"]);
  });
});

describe("an error that ends the subscription", () => {
  it.each([
    ["FORBIDDEN", "stopped: other"],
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
      server.onSubscribe = () => server.next(FIRST_MESSAGE);
      const { states } = watch();
      await pass(10);

      server.error(classification);
      await pass(1100);

      expect(states).toEqual(["connecting", "live", "retrying", "live"]);
      expect(server.subscribedAt).toHaveLength(2);
    },
  );

  it("is retried after a close the client does not repair", async () => {
    server.onSubscribe = () => server.next(FIRST_MESSAGE);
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
    expect(states).toEqual(["connecting", "live", "retrying", "stopped: other"]);
  });

  it("is retried after up to half as long again", async () => {
    vi.mocked(Math.random).mockReturnValue(0.999);
    server.onSubscribe = () => server.error("UNAVAILABLE");
    watch();

    await pass(10 * MINUTE);

    expect(waitsInSeconds()).toEqual([1.5, 3, 6, 12, 24, 45, 45, 45, 45, 45]);
  });

  it("stays retrying until the new subscription brings something", async () => {
    watch();
    const { states } = watch();
    await pass(10);
    server.error("UNAVAILABLE");

    await pass(20_000);
    expect(server.subscribedAt).toHaveLength(3);
    expect(states).toEqual(["connecting", "live", "retrying"]);

    server.next(FIRST_MESSAGE);
    expect(states).toEqual(["connecting", "live", "retrying", "live"]);
  });
});

describe("the count of retries", () => {
  async function failOnce() {
    server.onSubscribe = () => server.next(FIRST_MESSAGE);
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
