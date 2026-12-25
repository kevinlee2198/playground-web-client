interface Connection {
  authorization: string | null;
  queries: string[];
  subscriptions: string[];
  ended: string[];
  closedByClient: number | null;
  drop: (code?: number) => void;
}

const PING_INTERVAL_MS = 30_000;

export function createFakeSocketServer() {
  const server = {
    connections: [] as Connection[],
    subscribedAt: [] as number[],
    isReachable: true,
    isSilent: false,
    opensAfterMs: 0,
    closesAfterMs: 0,
    onSubscribe: () => {},
    last: () => server.connections[server.connections.length - 1],
    next: (_payload: unknown) => {},
    error: (..._classifications: string[]) => {},
    complete: () => {},
  };

  class FakeWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    readyState = FakeWebSocket.CONNECTING;
    onopen?: () => void;
    onerror?: ((event: Event) => void) | null;
    onclose?: ((event: { code: number; reason: string }) => void) | null;
    onmessage?: ((event: { data: string }) => void) | null;
    pings?: ReturnType<typeof setInterval>;
    connection: Connection = {
      authorization: null,
      queries: [],
      subscriptions: [],
      ended: [],
      closedByClient: null,
      drop: (code = 1006) => this.end(code),
    };

    constructor() {
      server.connections.push(this.connection);
      setTimeout(() => {
        if (!server.isReachable) {
          this.onerror?.(new Event("error"));
          return this.end(1006);
        }
        this.readyState = FakeWebSocket.OPEN;
        this.onopen?.();
      }, server.opensAfterMs);
    }

    end(code: number) {
      if (this.readyState === FakeWebSocket.CLOSED) return;
      this.readyState = FakeWebSocket.CLOSED;
      clearInterval(this.pings);
      this.onclose?.({ code, reason: "closed" });
    }

    deliver(message: object) {
      this.onmessage?.({ data: JSON.stringify(message) });
    }

    send(text: string) {
      const { type, id, payload } = JSON.parse(text);
      if (type === "connection_init") {
        this.connection.authorization = payload.Authorization ?? null;
        setTimeout(() => {
          this.deliver({ type: "connection_ack" });
          this.pings = setInterval(() => {
            if (!server.isSilent) this.deliver({ type: "ping" });
          }, PING_INTERVAL_MS);
        }, 0);
      }
      if (type === "complete") this.connection.ended.push(id);
      if (type !== "subscribe") return;
      this.connection.subscriptions.push(id);
      this.connection.queries.push(payload.query);
      server.subscribedAt.push(Date.now());
      server.next = (payload) => this.deliver({ id, type: "next", payload });
      server.error = (...classifications) =>
        this.deliver({
          id,
          type: "error",
          payload: classifications.map((classification) => ({
            message: "Refused",
            extensions: { classification },
          })),
        });
      server.complete = () => this.deliver({ id, type: "complete" });
      setTimeout(() => server.onSubscribe(), 0);
    }

    close(code: number) {
      this.readyState = FakeWebSocket.CLOSING;
      this.connection.closedByClient = code;
      setTimeout(() => this.end(code), server.closesAfterMs);
    }
  }

  return { server, FakeWebSocket };
}
