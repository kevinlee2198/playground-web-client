import { beforeEach, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ loadChatRoom: vi.fn(), loadMessages: vi.fn() }));
vi.mock("@/app/[locale]/chat/actions", () => actions);

import { GET as getMessages } from "@/app/api/chat/rooms/[id]/messages/route";
import { GET as getRoom } from "@/app/api/chat/rooms/[id]/route";
import { NextRequest } from "next/server";

const ROOM_URL = "http://localhost/api/chat/rooms/7";
const context = { params: Promise.resolve({ id: "7" }) };

beforeEach(() => {
  vi.resetAllMocks();
});

it("answers a room, not to be stored", async () => {
  actions.loadChatRoom.mockResolvedValue({ id: "7" });

  const response = await getRoom(new Request(ROOM_URL), context);

  expect(await response.json()).toEqual({ id: "7" });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(actions.loadChatRoom).toHaveBeenCalledExactlyOnceWith("7");
});

it("answers null for a room that could not be read", async () => {
  actions.loadChatRoom.mockResolvedValue(null);

  const response = await getRoom(new Request(ROOM_URL), context);

  expect(await response.json()).toBeNull();
});

it.each([
  ["the newest messages", "", undefined],
  ["the messages before a cursor", "?before=a%2Bb%3D", "a+b="],
])("answers %s, not to be stored", async (_, query, before) => {
  const page = { edges: [], pageInfo: {} };
  actions.loadMessages.mockResolvedValue(page);

  const response = await getMessages(new NextRequest(`${ROOM_URL}/messages${query}`), context);

  expect(await response.json()).toEqual(page);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(actions.loadMessages).toHaveBeenCalledExactlyOnceWith("7", 25, before);
});
