import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetAuthHeaders, mockFetch } = vi.hoisted(() => ({
  mockGetAuthHeaders: vi.fn(),
  mockFetch: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/graphql/auth-headers", () => ({
  getAuthHeaders: mockGetAuthHeaders,
}));

import { authRequest, request } from "@/lib/graphql/request";
import type { TypedDocument } from "@/lib/graphql/typed-document";

const GameDocument = "query Game($id:ID!){game(id:$id){id}}" as TypedDocument<
  { game: { id: string } | null },
  { id: string; after?: string | null }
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
  mockGetAuthHeaders.mockResolvedValue({ Authorization: "Bearer token" });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockFetch.mockReset();
  mockGetAuthHeaders.mockReset();
});

describe("request", () => {
  it("sends the document, its operation name and the variables, without reading the session", async () => {
    const result = await request(GameDocument, { id: '1"){me{id}}', after: undefined });

    expect(result).toEqual({ data: { game: null } });
    expect(sentRequest()).toEqual({
      url: "http://backend.test/graphql",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: {
        query: GameDocument,
        operationName: "Game",
        variables: { id: '1"){me{id}}' },
      },
    });
    expect(mockGetAuthHeaders).not.toHaveBeenCalled();
  });

  it("keeps a null variable, which clears a value", async () => {
    await request(GameDocument, { id: "1", after: null });

    expect(sentRequest().body.variables).toEqual({ id: "1", after: null });
  });

  it("passes the signal and the cache options to fetch", async () => {
    const { signal } = new AbortController();

    await request(MeDocument, {}, { signal, next: { revalidate: 60, tags: ["a", "b"] } });

    expect(sentRequest()).toMatchObject({
      signal,
      next: { revalidate: 60, tags: ["a", "b"] },
    });
  });

  it("throws with the operation name when the server does not answer with a result", async () => {
    mockFetch.mockResolvedValue(new Response(null, { status: 503 }));

    await expect(request(MeDocument)).rejects.toThrow("Me failed with status 503");
  });

  it("returns data and errors together and logs the errors with the operation name", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const errors = [{ message: "boom" }];
    mockFetch.mockResolvedValue(Response.json({ data: { me: { id: "1" } }, errors }));

    expect(await request(MeDocument)).toEqual({ data: { me: { id: "1" } }, errors });
    expect(log).toHaveBeenCalledWith("GraphQL errors in Me:", errors);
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

describe("authRequest", () => {
  it("adds the token", async () => {
    await authRequest(MeDocument);

    expect(sentRequest().headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer token",
    });
  });

  it("sends the request without a token when there is no session", async () => {
    mockGetAuthHeaders.mockResolvedValue({});

    await authRequest(MeDocument);

    expect(sentRequest().headers).toEqual({ "Content-Type": "application/json" });
  });

  it("does not ask the server when the token cannot be read", async () => {
    mockGetAuthHeaders.mockRejectedValue(new Error("KEYCLOAK_TIMEOUT"));

    await expect(authRequest(MeDocument)).rejects.toThrow("KEYCLOAK_TIMEOUT");
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
