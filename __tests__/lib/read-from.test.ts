// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken: async () => ({ kind: "noSession" }) }));

import { readRoute, type ReadResult } from "@/lib/graphql/read-for";
import { readFrom } from "@/lib/read-from";

interface Search {
  text: string;
  filter: { sports: string[]; after: string | null };
}

const PATH = "/api/read/search";
const SEARCH: Search = {
  text: 'Tom & "Jerry" 東京',
  filter: { sports: ["GOLF", "TENNIS"], after: null },
};

const read = vi.fn<(variables: Search) => Promise<ReadResult<{ found: string }>>>();
const GET = readRoute(read);
const readSearch = readFrom<typeof GET>(PATH);
const readSearchPrivately = readFrom<typeof GET>(PATH, "POST");
const mockFetch =
  vi.fn<(address: string, init: { signal: AbortSignal; method?: string; body?: string }) => Promise<Response>>();

function requestTo(address: string, init?: { method?: string; body?: string }) {
  return new NextRequest(new URL(address, "http://app.test"), {
    method: init?.method,
    body: init?.body,
  });
}

function neverAnswers(_address: string, { signal }: { signal: AbortSignal }) {
  return new Promise<Response>((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
}

describe("reading from a route", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    mockFetch.mockImplementation((address, init) => GET(requestTo(address, init)));
    read.mockResolvedValue({ kind: "loaded", data: { found: "東京" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    mockFetch.mockReset();
    read.mockReset();
  });

  it("brings the variables to the route unchanged and its result back", async () => {
    expect(await readSearch(SEARCH)).toEqual({ kind: "loaded", data: { found: "東京" } });
    expect(read.mock.calls).toEqual([[SEARCH]]);
  });

  it("keeps the variables out of the address when they are private", async () => {
    expect(await readSearchPrivately(SEARCH)).toEqual({ kind: "loaded", data: { found: "東京" } });
    expect(read.mock.calls).toEqual([[SEARCH]]);
    expect(mockFetch.mock.calls.map(([address]) => address)).toEqual([PATH]);
  });

  it("lets nobody keep the answer", async () => {
    const response = await GET(requestTo(`${PATH}?variables={}`));

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each([
    ["a broken address", `${PATH}?variables={"token":"made-up`, undefined],
    ["no variables", PATH, undefined],
    ["a broken body", PATH, { method: "POST", body: '{"token":"made-up' }],
  ])("refuses %s without repeating what was sent", async (_what, address, init) => {
    const response = await GET(requestTo(address, init));

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("");
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    {
      reason: "the route answers HTTP 500",
      answer: async () => Response.json({ kind: "loaded", data: {} }, { status: 500 }),
    },
    { reason: "the answer is not JSON", answer: async () => new Response("<html></html>") },
    {
      reason: "the connection is lost",
      answer: () => Promise.reject(new TypeError("Failed to fetch")),
    },
  ])("calls it failed when $reason", async ({ answer }) => {
    mockFetch.mockImplementation(answer);

    expect(await readSearch(SEARCH)).toEqual({ kind: "failed" });
  });

  it("calls it failed when the caller's signal is aborted", async () => {
    mockFetch.mockImplementation(neverAnswers);
    const caller = new AbortController();

    const result = readSearch(SEARCH, caller.signal);
    caller.abort();

    expect(await result).toEqual({ kind: "failed" });
  });

  it("calls it failed when the limit is reached", async () => {
    mockFetch.mockImplementation(neverAnswers);
    const limit = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);

    const result = readSearch(SEARCH, new AbortController().signal);
    limit.abort();

    expect(await result).toEqual({ kind: "failed" });
    expect(timeout.mock.calls).toEqual([[40_000]]);
  });
});
