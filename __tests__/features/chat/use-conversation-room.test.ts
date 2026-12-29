import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/app/api/read/chat-room-members/read-chat-room-members", () => ({
  readChatRoomMembers: vi.fn(),
}));

import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { readChatRoomMembers } from "@/app/api/read/chat-room-members/read-chat-room-members";
import { addMembers, removeMemberOf } from "@/components/chat/chat-members";
import { useConversationRoom } from "@/hooks/use-conversation-room";

type MembersAnswer = Awaited<ReturnType<typeof readChatRoomMembers>>;

let answer: PromiseWithResolvers<MembersAnswer>;

beforeEach(() => {
  answer = Promise.withResolvers();
  vi.mocked(readChatRoomMembers).mockReset().mockReturnValueOnce(answer.promise);
});

function member(id: string) {
  return {
    id: `m-${id}`,
    role: "MEMBER" as const,
    joinedDate: "2026-01-01T00:00:00Z",
    user: { id, displayName: `Player ${id}` },
  };
}

function membersPage(ids: string[], endCursor: string | null = null): ChatRoom["members"] {
  return {
    edges: ids.map((id) => ({ node: { ...member(id), canRemove: true, canChangeRole: false } })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

function roomWith(ids: string[], endCursor: string) {
  return {
    kind: "loaded" as const,
    data: {
      __typename: "GroupChatRoom" as const,
      id: "7",
      name: "League",
      canSendMessage: true,
      canAddMember: true,
      canModerateMessages: true,
      canLeave: true,
      members: membersPage(ids, endCursor),
    },
  };
}

function openRoomWithMore() {
  const { result } = renderHook(() => useConversationRoom());
  act(() => {
    const opening = result.current.startRoomRead();
    opening.show(roomWith(["1", "2"], "a"));
    opening.end();
  });
  let reading: Promise<unknown>;
  act(() => {
    reading = result.current.readMoreMembers("7", "a");
  });
  return {
    writers: result.current,
    async answerPage(ids: string[]) {
      await act(async () => {
        answer.resolve({ kind: "loaded", data: membersPage(ids) });
        await reading;
      });
    },
    shown: () => result.current.room?.members.edges.map(({ node }) => node.user.id),
    canRemove: () => result.current.room?.members.edges.map(({ node }) => node.canRemove),
  };
}

it("adds the next page after the members it follows", async () => {
  const { answerPage, shown } = openRoomWithMore();

  await answerPage(["3", "4"]);

  expect(readChatRoomMembers).toHaveBeenCalledExactlyOnceWith({ chatRoomId: "7", after: "a" });
  expect(shown()).toEqual(["1", "2", "3", "4"]);
});

it("does not bring back a member removed while their page is read", async () => {
  const { writers, answerPage, shown } = openRoomWithMore();

  act(() => writers.changeMembers(removeMemberOf("3")));
  await answerPage(["3", "4"]);

  expect(shown()).toEqual(["1", "2", "4"]);
});

it("does not list a member twice, and gives them the answers their page brings", async () => {
  const { writers, answerPage, shown, canRemove } = openRoomWithMore();

  act(() => writers.changeMembers(addMembers([member("4")])));
  expect(canRemove()).toEqual([true, true, undefined]);
  await answerPage(["3", "4"]);

  expect(shown()).toEqual(["1", "2", "4", "3"]);
  expect(canRemove()).toEqual([true, true, true, true]);
});

it("drops a page of a room that was read again meanwhile and ends elsewhere", async () => {
  const { writers, answerPage, shown } = openRoomWithMore();

  act(() => writers.startRoomRead().show(roomWith(["2", "3"], "b")));
  await answerPage(["3", "4"]);

  expect(shown()).toEqual(["2", "3"]);
});

it.each([
  { end: "a", expected: ["1", "2", "3", "4"] },
  { end: "b", expected: ["1", "2"] },
])("after a whole read that ends at $end, shows $expected for a page that came first", async ({ end, expected }) => {
  const { writers, answerPage, shown } = openRoomWithMore();
  const again = writers.startRoomRead();

  await answerPage(["3", "4"]);
  expect(shown()).toEqual(["1", "2", "3", "4"]);
  act(() => again.show(roomWith(["1", "2"], end)));

  expect(shown()).toEqual(expected);
});

it("keeps a page that was asked for before the room was read again and still fits", async () => {
  const { writers, answerPage, shown } = openRoomWithMore();

  act(() => writers.startRoomRead().show(roomWith(["1", "2"], "a")));
  await answerPage(["3", "4"]);

  expect(shown()).toEqual(["1", "2", "3", "4"]);
});
