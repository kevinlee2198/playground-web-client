import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readChatRoom, readMessages } from "@/components/chat/conversation-reads";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => Response.json(null));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("reads a room and its messages under the room's own address", async () => {
  const { signal } = new AbortController();

  await readChatRoom("a/b", signal);
  await readMessages("a/b", { signal });
  await readMessages("a/b", { before: "a+b=" });

  expect(fetchMock.mock.calls).toEqual([
    ["/api/chat/rooms/a%2Fb", { signal }],
    ["/api/chat/rooms/a%2Fb/messages", { signal }],
    ["/api/chat/rooms/a%2Fb/messages?before=a%2Bb%3D", { signal: undefined }],
  ]);
});

it("fails when the answer is not a success", async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 500 }));

  await expect(readChatRoom("7")).rejects.toThrow("The answer has status 500");
});
