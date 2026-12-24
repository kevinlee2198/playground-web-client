// @vitest-environment node
import { BailoutToCSRError } from "next/dist/shared/lib/lazy-dynamic/bailout-to-csr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runWithFetchCache } from "../../helpers/next-request";

const { readToken, currentCookieHeaders, rememberSessionEnd, fetchMock, keep } = vi.hoisted(() => ({
  readToken: vi.fn(),
  currentCookieHeaders: vi.fn(),
  rememberSessionEnd: vi.fn(),
  fetchMock: vi.fn(),
  keep: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/auth", () => ({ rememberSessionEnd }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken, currentCookieHeaders }));

import { exchange } from "@/lib/graphql/exchange";

const READ = { query: "query Me{me{id}}", operationName: "Me" };
const SAVE = { query: "mutation Leave{leave}", operationName: "Leave" };
const OLD_SAVE = { query: "mutation { leave }" };
const DATA = { me: { id: "1" } };

const ALICE = {
  kind: "token",
  token: "token",
  expiresAt: null,
  subject: "alice",
  session: "alice-session",
  name: "Alice",
  keep,
};
const NO_SESSION = { kind: "noSession" };
const REFUSED = { kind: "refused", session: "alice-session" };
const NO_TOKEN = {
  kind: "unavailable",
  viewer: { subject: "alice", session: "alice-session", name: "Alice" },
};
const UNREADABLE = { kind: "unavailable", viewer: null };

const ANSWER = { kind: "answer", data: DATA, errors: [] };
const SIGNED_OUT = { kind: "signedOut", session: null };
const UNAVAILABLE = { kind: "unavailable" };
const UNANSWERED = { kind: "unanswered", reference: null };

const required = { auth: "required" } as const;

function failure(classification: string) {
  return { message: "No", path: ["me"], extensions: { classification } };
}

function reply(body: string | null, status: number, contentType?: string) {
  return () =>
    new Response(body, { status, headers: contentType ? { "content-type": contentType } : {} });
}

function graphQL(body: object, status = 200, contentType = "application/graphql-response+json") {
  return reply(JSON.stringify(body), status, contentType);
}

function answerWith(answer: () => Response) {
  fetchMock.mockImplementation(async () => answer());
}

function sentWith() {
  return fetchMock.mock.calls.map(([, { headers }]) => headers.Authorization ?? null);
}

function limitOf(controller: AbortController) {
  return vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
}

function runOut(limit: AbortController) {
  limit.abort(new DOMException("The time limit has passed", "TimeoutError"));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  answerWith(graphQL({ data: DATA }));
  readToken.mockResolvedValue(ALICE);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
  readToken.mockReset();
  keep.mockReset();
  currentCookieHeaders.mockReset();
  rememberSessionEnd.mockReset();
});

describe("what came back", () => {
  it.each<[string, () => Response, object]>([
    ["data", graphQL({ data: DATA }), ANSWER],
    ["plain JSON", graphQL({ data: DATA }, 200, "application/json;charset=UTF-8"), ANSWER],
    [
      "data beside errors",
      graphQL({ data: DATA, errors: [failure("NOT_FOUND")] }),
      { kind: "answer", data: DATA, errors: [failure("NOT_FOUND")] },
    ],
    [
      "errors without data",
      graphQL({ errors: [failure("UNAUTHORIZED")] }),
      { kind: "answer", data: null, errors: [failure("UNAUTHORIZED")] },
    ],
    [
      "HTTP 400 with a GraphQL body",
      graphQL({ errors: [failure("BAD_REQUEST")] }, 400),
      { kind: "notAccepted", reference: null },
    ],
    ["HTTP 400 without a GraphQL body", graphQL({ error: "Bad Request" }, 400), UNANSWERED],
    ["HTTP 400 as a problem", graphQL({ status: 400 }, 400, "application/problem+json"), UNANSWERED],
    ["HTTP 401", reply(null, 401), UNAVAILABLE],
    ["HTTP 503 as a problem", graphQL({ status: 503 }, 503, "application/problem+json"), UNAVAILABLE],
    ["HTTP 503 as a page", reply("<html>", 503, "text/html"), UNANSWERED],
    ["HTTP 500 with a GraphQL body", graphQL({ data: DATA }, 500), UNANSWERED],
    ["HTTP 403", reply(null, 403), UNANSWERED],
    ["HTTP 200 as a page", reply("<html>", 200, "text/html"), UNANSWERED],
    ["HTTP 200 as a page with a GraphQL body", graphQL({ data: DATA }, 200, "text/html"), UNANSWERED],
    ["HTTP 500 with JSON that breaks off", reply('{"data":', 500, "application/json"), UNANSWERED],
    ["HTTP 401 with JSON that breaks off", reply('{"data":', 401, "application/json"), UNAVAILABLE],
    ["JSON that is not GraphQL", graphQL({ hello: 1 }), UNANSWERED],
    ["JSON null", reply("null", 200, "application/json"), UNANSWERED],
    ["JSON that breaks off", reply('{"data":', 200, "application/json"), UNANSWERED],
  ])("%s", async (_what, answer, expected) => {
    answerWith(answer);

    expect(await exchange(READ, required)).toEqual(expected);
  });

  it("a connection that is refused is unanswered", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    expect(await exchange(READ, required)).toEqual(UNANSWERED);
  });

  it("lets the signals pass by which Next stops a render", async () => {
    const signal = new BailoutToCSRError("a test");
    readToken.mockRejectedValue(signal);

    await expect(exchange(READ, required)).rejects.toBe(signal);
  });
});

describe("who is asking", () => {
  const SENT = [ANSWER, ["Bearer token"]];
  const SENT_WITHOUT_TOKEN = [ANSWER, [null]];
  const NOT_SENT = [SIGNED_OUT, []];

  it.each([
    ["{ owner }, no session", { owner: "alice" }, READ, NO_SESSION, NOT_SENT],
    ["{ owner }, the owner", { owner: "alice" }, SAVE, ALICE, SENT],
    [
      "{ owner }, another person",
      { owner: "bob" },
      READ,
      ALICE,
      [{ kind: "someoneElse" }, []],
    ],
    ["{ owner: null }, a read, no session", { owner: null }, READ, NO_SESSION, SENT_WITHOUT_TOKEN],
    ["{ owner: null }, a read, a session", { owner: null }, READ, ALICE, SENT],
    ["{ owner: null }, a mutation, no session", { owner: null }, SAVE, NO_SESSION, NOT_SENT],
    ["{ owner: null }, a mutation, a session", { owner: null }, SAVE, ALICE, NOT_SENT],
    ["{ owner: null }, an old mutation", { owner: null }, OLD_SAVE, ALICE, NOT_SENT],
    ["required, no session", "required", READ, NO_SESSION, NOT_SENT],
    ["required, a session", "required", READ, ALICE, SENT],
    ["optional, no session", "optional", READ, NO_SESSION, SENT_WITHOUT_TOKEN],
    ["optional, a session", "optional", READ, ALICE, SENT],
    ["optional, a mutation, no session", "optional", SAVE, NO_SESSION, NOT_SENT],
    ["optional, a mutation, a session", "optional", SAVE, ALICE, SENT],
    ["none, a mutation", "none", SAVE, ALICE, NOT_SENT],
  ] as const)("%s", async (_row, auth, body, session, [expected, sent]) => {
    readToken.mockResolvedValue(session);

    expect(await exchange(body, { auth })).toEqual(expected);
    expect(sentWith()).toEqual(sent);
    expect(rememberSessionEnd).not.toHaveBeenCalled();
  });

  it("none reads no session", async () => {
    expect(await exchange(READ, { auth: "none" })).toEqual(ANSWER);
    expect(sentWith()).toEqual([null]);
    expect(readToken).not.toHaveBeenCalled();
  });

  it("a save for A with B's cookies is not sent", async () => {
    readToken.mockResolvedValue({ ...ALICE, subject: "bob", session: "bob-session" });

    expect(await exchange(SAVE, { auth: { owner: "alice" } })).toEqual({ kind: "someoneElse" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(keep).not.toHaveBeenCalled();
  });

  describe.each([
    ["optional", "optional"],
    ["required", "required"],
    ["{ owner }", { owner: "alice" }],
    ["{ owner: null }", { owner: null }],
  ] as const)("%s", (_name, auth) => {
    it("a refused session is signed out, says which session it was, and is remembered as ended", async () => {
      const cookies = new Headers({ cookie: "of-this-request" });
      currentCookieHeaders.mockResolvedValue(cookies);
      readToken.mockResolvedValue(REFUSED);

      expect(await exchange(READ, { auth })).toEqual({
        kind: "signedOut",
        session: "alice-session",
      });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(rememberSessionEnd.mock.calls).toEqual([[cookies]]);
    });

    it.each([
      ["a token that cannot be fetched", NO_TOKEN],
      ["a session that cannot be read", UNREADABLE],
    ])("%s sends nothing and names nobody", async (_what, result) => {
      readToken.mockResolvedValue(result);

      expect(await exchange(READ, { auth })).toStrictEqual(UNAVAILABLE);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe("keeping the session", () => {
  it.each<[string, () => Response]>([
    ["data", graphQL({ data: DATA })],
    ["another error", graphQL({ errors: [failure("FORBIDDEN")] })],
    ["HTTP 400", graphQL({ errors: [failure("BAD_REQUEST")] }, 400)],
    ["HTTP 500", reply(null, 500)],
    ["HTTP 503 as a problem", graphQL({ status: 503 }, 503, "application/problem+json")],
    ["a page", reply("<html>", 200, "text/html")],
    ["JSON that breaks off", reply('{"data":', 200, "application/json")],
  ])("stores it after %s", async (_what, answer) => {
    answerWith(answer);

    await exchange(READ, required);

    expect(keep).toHaveBeenCalledOnce();
  });

  it("a 401 is unavailable and stores nothing", async () => {
    answerWith(reply(null, 401));

    expect(await exchange(SAVE, required)).toEqual(UNAVAILABLE);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(keep).not.toHaveBeenCalled();
  });

  it("stores nothing after an error with UNAUTHORIZED", async () => {
    const errors = [failure("NOT_FOUND"), failure("UNAUTHORIZED")];
    answerWith(graphQL({ data: DATA, errors }));

    expect(await exchange(READ, required)).toEqual({ kind: "answer", data: DATA, errors });
    expect(keep).not.toHaveBeenCalled();
  });

  it.each([
    [400, { kind: "notAccepted", reference: null }],
    [500, UNANSWERED],
  ])("stores nothing after UNAUTHORIZED with HTTP %i", async (status, expected) => {
    answerWith(graphQL({ errors: [failure("UNAUTHORIZED")] }, status));

    expect(await exchange(READ, required)).toEqual(expected);
    expect(keep).not.toHaveBeenCalled();
  });

  it("an answer stays an answer when the session cannot be stored", async () => {
    keep.mockRejectedValue(new Error("secret"));

    expect(await exchange(SAVE, required)).toEqual(ANSWER);
    expect(vi.mocked(console.error).mock.calls).toEqual([
      ["GraphQL request Leave: session not stored (Error)"],
    ]);
  });

  it("stores nothing when the connection is refused", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    await exchange(READ, required);

    expect(keep).not.toHaveBeenCalled();
  });

  it("stores nothing when the caller cancels", async () => {
    const caller = new AbortController();
    fetchMock.mockImplementation(async (_url, { signal }) => {
      caller.abort();
      throw signal.reason;
    });

    expect(await exchange(READ, { ...required, signal: caller.signal })).toEqual(UNANSWERED);
    expect(keep).not.toHaveBeenCalled();
  });

  it("stores it when the caller cancels after the status has arrived", async () => {
    const caller = new AbortController();
    fetchMock.mockImplementation(async (_url, { signal }) => {
      const body = new ReadableStream({
        pull(controller) {
          caller.abort();
          controller.error(signal.reason);
        },
      });
      return new Response(body, { headers: { "content-type": "application/json" } });
    });

    expect(await exchange(SAVE, { ...required, signal: caller.signal })).toEqual(UNANSWERED);
    expect(keep).toHaveBeenCalledOnce();
  });

  it("stores it after a timeout before the answer", async () => {
    const limit = new AbortController();
    limitOf(limit);
    fetchMock.mockImplementation(async (_url, { signal }) => {
      runOut(limit);
      throw signal.reason;
    });

    expect(await exchange(SAVE, required)).toEqual(UNANSWERED);
    expect(keep).toHaveBeenCalledOnce();
  });

  it("stores it after a timeout while reading the answer", async () => {
    const limit = new AbortController();
    limitOf(limit);
    fetchMock.mockImplementation(async (_url, { signal }) => {
      const body = new ReadableStream({
        pull(controller) {
          runOut(limit);
          controller.error(signal.reason);
        },
      });
      return new Response(body, { headers: { "content-type": "application/json" } });
    });

    expect(await exchange(SAVE, required)).toEqual(UNANSWERED);
    expect(keep).toHaveBeenCalledOnce();
  });
});

describe("the log", () => {
  const SECRETS = {
    subject: "secret-subject",
    session: "secret-session",
    token: "secret-token",
  };
  const SECRET_SAVE = { ...SAVE, variables: { id: "secret-id" } };
  const failedFetch = Object.assign(new TypeError("fetch failed at http://backend.test/secret"), {
    cause: Object.assign(new Error("connect secret-address"), { code: "ECONNREFUSED" }),
  });

  it.each<[string, () => Response, string]>([
    [
      "a 503",
      graphQL({ detail: "secret" }, 503, "application/problem+json"),
      "GraphQL request Leave: unavailable (HTTP 503)",
    ],
    ["a 401", reply("secret", 401), "GraphQL request Leave: unavailable (HTTP 401)"],
    ["a 500", reply("secret", 500), "GraphQL request Leave: unanswered (HTTP 500)"],
    [
      "a 400",
      graphQL({ errors: [{ message: "secret" }] }, 400),
      "GraphQL request Leave: notAccepted (HTTP 400)",
    ],
    [
      "JSON that breaks off",
      reply('{"data":"secret', 200, "application/json"),
      "GraphQL request Leave: unanswered (SyntaxError)",
    ],
    [
      "a refused connection",
      () => {
        throw failedFetch;
      },
      "GraphQL request Leave: unanswered (TypeError ECONNREFUSED)",
    ],
    [
      "a timeout",
      () => {
        throw new DOMException("secret", "TimeoutError");
      },
      "GraphQL request Leave: unanswered (TimeoutError)",
    ],
  ])("says once why %s failed, and nothing that is secret", async (_what, answer, line) => {
    readToken.mockResolvedValue({ ...ALICE, ...SECRETS });
    answerWith(answer);

    await exchange(SECRET_SAVE, required);

    expect(sentWith()).toEqual(["Bearer secret-token"]);
    expect(vi.mocked(console.error).mock.calls).toEqual([[line]]);
  });

  it("does without the name of an old request", async () => {
    answerWith(reply(null, 500));

    await exchange(OLD_SAVE, required);

    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      "GraphQL request: unanswered (HTTP 500)",
    );
  });

  it.each([
    ["an answer", ALICE],
    ["a refused session", REFUSED],
    ["a token that cannot be fetched, which its reader logs", NO_TOKEN],
  ])("stays empty after %s", async (_what, session) => {
    readToken.mockResolvedValue(session);

    await exchange(READ, required);

    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("the time limit", () => {
  it("is 30 seconds, counted from before the token is read", async () => {
    const timeout = limitOf(new AbortController());
    readToken.mockImplementation(async () => {
      expect(timeout).toHaveBeenCalledExactlyOnceWith(30_000);
      return ALICE;
    });

    expect(await exchange(READ, required)).toEqual(ANSWER);
    expect(timeout).toHaveBeenCalledOnce();
  });

  it("does not include storing the session", async () => {
    const limit = new AbortController();
    limitOf(limit);
    keep.mockImplementation(async () => runOut(limit));

    expect(await exchange(READ, required)).toEqual(ANSWER);
  });

  it("leaves a cached read cached", async () => {
    const cached = { auth: "none", next: { revalidate: 60 } } as const;

    const answers = await runWithFetchCache(fetchMock, async () => [
      await exchange(READ, cached),
      await exchange(READ, cached),
    ]);

    expect(answers).toEqual([ANSWER, ANSWER]);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
