import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockReadToken, mockFetch } = vi.hoisted(() => ({
  mockReadToken: vi.fn(),
  mockFetch: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/auth", () => ({ rememberSessionEnd: async () => {} }));
vi.mock("@/lib/graphql/access-token", () => ({
  readToken: mockReadToken,
  currentCookieHeaders: async () => new Headers(),
}));

import { authExchange } from "@/lib/graphql/request";
import type { TypedDocument } from "@/lib/graphql/typed-document";

const GameDocument = "query Game($id:ID!){game(id:$id){id}}" as TypedDocument<
  { game: { id: string } | null },
  { id: string; after?: string | null }
>;
const MeDocument = "query Me{me{id}}" as TypedDocument<
  { me: { id: string } },
  { [key: string]: never }
>;

const optional = { auth: "optional" } as const;

function sentRequest() {
  const [url, { body, ...init }] = mockFetch.mock.calls[0];
  return { url, body: JSON.parse(body), ...init };
}

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
  mockFetch.mockImplementation(async () => Response.json({ data: { game: null } }));
  mockReadToken.mockResolvedValue({
    kind: "token",
    token: "token",
    expiresAt: null,
    subject: "alice",
    session: "session",
    keep: async () => {},
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockFetch.mockReset();
  mockReadToken.mockReset();
});

describe("authExchange", () => {
  it("sends the document, its operation name and the variables, with the token", async () => {
    await authExchange(GameDocument, { id: '1"){me{id}}', after: undefined }, optional);

    expect(sentRequest()).toEqual({
      url: "http://backend.test/graphql",
      signal: expect.any(AbortSignal),
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer token" },
      body: {
        query: GameDocument,
        operationName: "Game",
        variables: { id: '1"){me{id}}' },
      },
    });
  });

  it("keeps a null variable, which clears a value", async () => {
    await authExchange(GameDocument, { id: "1", after: null }, optional);

    expect(sentRequest().body.variables).toEqual({ id: "1", after: null });
  });

  it("checks the variables against the document", () => {
    const misuse = () => {
      // @ts-expect-error a variable is missing
      void authExchange(GameDocument, {}, optional);
      // @ts-expect-error an id is text
      void authExchange(GameDocument, { id: 1 }, optional);
      // @ts-expect-error the document has no variables
      void authExchange(MeDocument, { id: "1" }, optional);
      // @ts-expect-error a plain string is not a document
      void authExchange("query Me{me{id}}", {}, optional);
    };
    expect(misuse).toBeTypeOf("function");
  });

  it("returns what came back and logs the operation name and the classifications only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const errors = [{ message: "boom", extensions: { classification: "FORBIDDEN" } }];
    mockFetch.mockResolvedValue(Response.json({ data: null, errors }));

    expect(await authExchange(MeDocument, {}, { auth: "required" })).toEqual({
      kind: "answer",
      data: null,
      errors,
    });
    expect(log).toHaveBeenCalledWith("GraphQL errors in Me:", ["FORBIDDEN"]);
  });

  it("does not throw when nothing was sent", async () => {
    expect(await authExchange(MeDocument, {}, { auth: { owner: "bob" } })).toEqual({
      kind: "someoneElse",
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
