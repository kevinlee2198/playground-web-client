// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken: async () => ({ kind: "noSession" }) }));

import { GameCatchUpDocument } from "@/app/api/games/[id]/live/game-catch-up.generated";
import { readFor } from "@/lib/graphql/read-for";

const game = { id: "7" };

function readGame(needs: "person" | "anyone") {
  return readFor(needs, GameCatchUpDocument, { id: "7" }, (data) => data.game);
}

function errorsOf(...classifications: string[]) {
  return classifications.map((classification) => ({
    message: "No game",
    extensions: { classification },
  }));
}

describe("readFor", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    mockFetch.mockReset();
  });

  it("returns the picked field, also when errors came with it", async () => {
    mockFetch.mockResolvedValue(
      Response.json({ data: { game }, errors: errorsOf("INTERNAL_ERROR") }),
    );

    expect(await readGame("anyone")).toEqual({ kind: "loaded", data: game });
  });

  it("asks for a sign-in and sends nothing when a person's read has no session", async () => {
    expect(await readGame("person")).toEqual({ kind: "signIn" });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends an anyone's read without a token when there is no session", async () => {
    mockFetch.mockResolvedValue(Response.json({ data: { game } }));

    expect(await readGame("anyone")).toEqual({ kind: "loaded", data: game });
    expect(mockFetch).toHaveBeenCalledOnce();
    expect(new Headers(mockFetch.mock.calls[0][1].headers).has("Authorization")).toBe(false);
  });

  it.each([
    { reason: "no error", errors: [] },
    { reason: "NOT_FOUND", errors: errorsOf("NOT_FOUND") },
    { reason: "FORBIDDEN", errors: errorsOf("FORBIDDEN") },
  ])(
    "calls a missing field not found when the server gives no reason, or only NOT_FOUND and FORBIDDEN: $reason",
    async ({ errors }) => {
      mockFetch.mockResolvedValue(Response.json({ data: { game: null }, errors }));

      expect(await readGame("anyone")).toEqual({ kind: "notFound" });
    },
  );

  it.each([
    {
      reason: "INTERNAL_ERROR",
      response: () => Response.json({ data: { game: null }, errors: errorsOf("INTERNAL_ERROR") }),
    },
    {
      reason: "NOT_FOUND together with INTERNAL_ERROR",
      response: () =>
        Response.json({
          data: { game: null },
          errors: errorsOf("NOT_FOUND", "INTERNAL_ERROR"),
        }),
    },
    {
      reason: "no data at all",
      response: () => Response.json({ data: null, errors: errorsOf("INTERNAL_ERROR") }),
    },
    { reason: "HTTP 503", response: () => new Response(null, { status: 503 }) },
    { reason: "HTTP 401", response: () => new Response(null, { status: 401 }) },
  ])(
    "calls it failed for any other error, and for a request without an answer: $reason",
    async ({ response }) => {
      mockFetch.mockResolvedValue(response());

      expect(await readGame("anyone")).toEqual({ kind: "failed" });
    },
  );
});
