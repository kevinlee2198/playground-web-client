import {
  addMembers,
  removeMemberOf,
  replaceMember,
  transferOwnershipTo,
} from "@/components/chat/chat-members";
import type { ChatRoomMemberFragment } from "@/components/chat/member-list-panel.generated";
import { ChatRoomRole } from "@/graphql/enums.generated";
import { expect, it } from "vitest";

function member(userId: string, role: ChatRoomRole = ChatRoomRole.MEMBER): ChatRoomMemberFragment {
  return {
    id: `m${userId}`,
    role,
    joinedDate: "2026-01-01T00:00:00Z",
    user: { id: userId, displayName: `User ${userId}` },
  };
}

const ada = { node: member("1", ChatRoomRole.OWNER) };
const bob = { node: member("2") };

it.each([
  ["adding", addMembers([member("3")])],
  ["removing", removeMemberOf("2")],
  ["changing a role", replaceMember(member("2", ChatRoomRole.ADMIN))],
  ["transferring", transferOwnershipTo("2")],
])("%s twice is the same as once", (_, change) => {
  const once = change([ada, bob]);

  expect(once).not.toEqual([ada, bob]);
  expect(change(once)).toEqual(once);
});

const answeredBob = { node: { ...member("2"), canRemove: true, canChangeRole: false } };

it("replaces a member without answers with the same one with answers, in place", () => {
  const change = addMembers([answeredBob.node]);

  expect(change([bob, ada])).toEqual([answeredBob, ada]);
});

it.each([
  ["without answers", bob.node],
  ["with other answers, asked for earlier", { ...answeredBob.node, canChangeRole: true }],
])("keeps a member with answers when the same one comes %s", (_, same) => {
  const change = addMembers([same]);

  expect(change([answeredBob, ada])).toEqual([answeredBob, ada]);
});

it("drops every row's answers when the ownership goes to somebody else", () => {
  const cy = { node: { ...member("3"), canRemove: true, canChangeRole: true } };

  expect(transferOwnershipTo("2")([ada, answeredBob, cy])).toEqual([
    { node: member("1", ChatRoomRole.MEMBER) },
    { node: member("2", ChatRoomRole.OWNER) },
    { node: member("3") },
  ]);
});
