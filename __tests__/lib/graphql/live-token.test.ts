import { afterEach, expect, it, vi } from "vitest";
import { readLiveToken } from "@/lib/graphql/live-token";

function answerWith(response: Response) {
  const send = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", send);
  return send;
}

afterEach(() => vi.unstubAllGlobals());

it("sends a POST and returns the token", async () => {
  const live = { token: "live", expiresAt: 1000, subject: "person" };
  const send = answerWith(Response.json(live));

  expect(await readLiveToken()).toEqual(live);
  expect(send).toHaveBeenCalledExactlyOnceWith("/api/live-token", { method: "POST" });
});

it("returns null when nobody is signed in", async () => {
  answerWith(Response.json(null));

  expect(await readLiveToken()).toBeNull();
});

it("throws when the token is unavailable", async () => {
  answerWith(new Response(null, { status: 503 }));

  await expect(readLiveToken()).rejects.toThrow("The live token answered 503");
});
