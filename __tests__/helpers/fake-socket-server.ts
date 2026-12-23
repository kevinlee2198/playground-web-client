interface Connection {
  subscriptions: string[];
  ended: string[];
  closedByClient: number | null;
  drop: (code?: number) => void;
}

export function createFakeSocketServer() {
  const server = {
    connections: [] as Connection[],
    subscribedAt: [] as number[],
    isReachable: true,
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
    onclose?: ((event: { code: number; reason: string }) => void) | null;
    onmessage?: ((event: { data: string }) => void) | null;
    connection: Connection = {
      subscriptions: [],
      ended: [],
      closedByClient: null,
      drop: (code = 1006) => this.end(code),
    };

    constructor() {
      server.connections.push(this.connection);
      setTimeout(() => {
        if (!server.isReachable) return this.end(1006);
        this.readyState = FakeWebSocket.OPEN;
        this.onopen?.();
      }, 0);
    }

    end(code: number) {
      if (this.readyState === FakeWebSocket.CLOSED) return;
      this.readyState = FakeWebSocket.CLOSED;
      this.onclose?.({ code, reason: "closed" });
    }

    deliver(message: object) {
      this.onmessage?.({ data: JSON.stringify(message) });
    }

    send(text: string) {
      const { type, id } = JSON.parse(text);
      if (type === "connection_init") setTimeout(() => this.deliver({ type: "connection_ack" }), 0);
      if (type === "complete") this.connection.ended.push(id);
      if (type !== "subscribe") return;
      this.connection.subscriptions.push(id);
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
      this.connection.closedByClient = code;
      setTimeout(() => this.end(code), 0);
    }
  }

  return { server, FakeWebSocket };
}
