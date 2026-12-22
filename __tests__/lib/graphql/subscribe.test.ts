import type { Client } from "graphql-ws";
import { expect, it, vi } from "vitest";
import { subscribe } from "@/lib/graphql/subscribe";
import type { TypedDocument } from "@/lib/graphql/typed-document";

it("sends the document as it is, with its name and its variables, and passes the sink on", () => {
  const document =
    "subscription ScoreChanged($id: ID!) { score(id: $id) }" as unknown as TypedDocument<
      { score: number },
      { id: string }
    >;
  const unsubscribe = vi.fn();
  const client = { subscribe: vi.fn(() => unsubscribe) };
  const sink = { next: vi.fn(), error: vi.fn(), complete: vi.fn() };

  const stop = subscribe(client as unknown as Client, document, { id: "1" }, sink);

  expect(client.subscribe).toHaveBeenCalledWith(
    { operationName: "ScoreChanged", query: document, variables: { id: "1" } },
    sink,
  );
  expect(stop).toBe(unsubscribe);
});
