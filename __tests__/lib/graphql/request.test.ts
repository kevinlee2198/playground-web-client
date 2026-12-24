import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockReadToken, mockFetch, keep } = vi.hoisted(() => ({
  mockReadToken: vi.fn(),
  mockFetch: vi.fn(),
  keep: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/auth", () => ({ rememberSessionEnd: async () => {} }));
vi.mock("@/lib/graphql/access-token", () => ({
  readToken: mockReadToken,
  currentCookieHeaders: async () => new Headers(),
  SignedOutError: class extends Error {
    constructor(readonly session: string | null) {
      super("The session has ended");
    }
  },
}));

import { authExchange, authRequest, request } from "@/lib/graphql/request";
import type { TypedDocument } from "@/lib/graphql/typed-document";

const GameDocument = "query Game($id:ID!){game(id:$id){id}}" as TypedDocument<
  { game: { id: string } | null },
  { id: string; after?: string | null }
>;
const LeaveDocument = "mutation Leave{leave}" as TypedDocument<
  { leave: boolean },
  { [key: string]: never }
>;
const MeDocument = "query Me{me{id}}" as TypedDocument<
  { me: { id: string } },
  { [key: string]: never }
>;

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
    keep,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockFetch.mockReset();
  mockReadToken.mockReset();
  keep.mockReset();
});

describe("request", () => {
  it("sends the document, its operation name and the variables, without reading the session", async () => {
    const result = await request(GameDocument, { id: '1"){me{id}}', after: undefined });

    expect(result).toEqual({ data: { game: null } });
    expect(sentRequest()).toEqual({
      url: "http://backend.test/graphql",
      signal: expect.any(AbortSignal),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: {
        query: GameDocument,
        operationName: "Game",
        variables: { id: '1"){me{id}}' },
      },
    });
    expect(mockReadToken).not.toHaveBeenCalled();
  });

  it("keeps a null variable, which clears a value", async () => {
    await request(GameDocument, { id: "1", after: null });

    expect(sentRequest().body.variables).toEqual({ id: "1", after: null });
  });

  it("passes the signal and the cache options to fetch", async () => {
    const caller = new AbortController();

    await request(
      MeDocument,
      {},
      { signal: caller.signal, next: { revalidate: 60, tags: ["a", "b"] } },
    );

    const { signal, next } = sentRequest();
    expect(next).toEqual({ revalidate: 60, tags: ["a", "b"] });
    expect(signal.aborted).toBe(false);
    caller.abort();
    expect(signal.aborted).toBe(true);
  });

  it("throws with the operation name when the server does not answer with a result", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch.mockResolvedValue(new Response(null, { status: 500 }));

    await expect(request(MeDocument)).rejects.toThrow("GraphQL request Me failed: unanswered");
  });

  it("returns data and errors together and logs the operation name and the classifications only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const errors = [{ message: "boom", extensions: { classification: "FORBIDDEN" } }];
    mockFetch.mockResolvedValue(Response.json({ data: { me: { id: "1" } }, errors }));

    expect(await request(MeDocument)).toEqual({ data: { me: { id: "1" } }, errors });
    expect(log).toHaveBeenCalledWith("GraphQL errors in Me:", ["FORBIDDEN"]);
  });

  it("checks the variables against the document", () => {
    const misuse = () => {
      // @ts-expect-error the variables are missing
      void request(GameDocument);
      // @ts-expect-error an id is text
      void request(GameDocument, { id: 1 });
      // @ts-expect-error the document has no variables
      void request(MeDocument, { id: "1" });
      // @ts-expect-error a plain string is not a document
      void request("query Me{me{id}}");
    };
    expect(misuse).toBeTypeOf("function");
  });
});

describe("a mutation sent with request", () => {
  it("is not sent", async () => {
    await expect(request(LeaveDocument)).rejects.toMatchObject({ session: null });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("authRequest", () => {
  it("adds the token", async () => {
    await authRequest(MeDocument);

    expect(sentRequest().headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer token",
    });
  });

  it("does not send a mutation when there is no session", async () => {
    mockReadToken.mockResolvedValue({ kind: "noSession" });

    await expect(authRequest(LeaveDocument)).rejects.toMatchObject({ session: null });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends a mutation with the token", async () => {
    await authRequest(LeaveDocument);

    expect(sentRequest().headers).toMatchObject({ Authorization: "Bearer token" });
  });

  it("sends a read without a token when there is no session", async () => {
    mockReadToken.mockResolvedValue({ kind: "noSession" });

    await authRequest(MeDocument);

    expect(sentRequest().headers).toEqual({ "Content-Type": "application/json" });
  });

  it.each([
    [{ kind: "unavailable" }, { message: "GraphQL request Me failed: unavailable" }],
    [{ kind: "refused", session: "session" }, { session: "session" }],
  ])("sends nothing when the token is $kind", async (result, error) => {
    mockReadToken.mockResolvedValue(result);

    await expect(authRequest(MeDocument)).rejects.toMatchObject(error);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("keeps the session once the server has accepted the token", async () => {
    await authRequest(MeDocument);
    expect(keep).toHaveBeenCalledOnce();

    vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetch.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(authRequest(MeDocument)).rejects.toThrow("GraphQL request Me failed: unavailable");
    expect(keep).toHaveBeenCalledOnce();
  });
});

describe("authExchange", () => {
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
