import { addMembers, removeMemberOf, setRoles } from "@/components/chat/chat-members";
import { ChatRoomRole } from "@/graphql/enums.generated";
import type { ChatRoomMemberNode } from "@/lib/types/chat";
import { expect, it } from "vitest";

function member(userId: string, role: ChatRoomRole = ChatRoomRole.MEMBER): ChatRoomMemberNode {
  return {
    id: `m${userId}`,
    role,
    joinedDate: "2026-01-01T00:00:00Z",
    user: { id: userId, firstName: null, lastName: null, displayName: `User ${userId}` },
  };
}

const ada = { cursor: "ada", node: member("1", ChatRoomRole.OWNER) };
const bob = { cursor: "bob", node: member("2") };

it.each([
  ["adding", addMembers([member("3")])],
  ["removing", removeMemberOf("2")],
  ["changing roles", setRoles({ 1: ChatRoomRole.MEMBER, 2: ChatRoomRole.OWNER })],
])("%s twice is the same as once", (_, change) => {
  const once = change([ada, bob]);

  expect(once).not.toEqual([ada, bob]);
  expect(change(once)).toEqual(once);
});
