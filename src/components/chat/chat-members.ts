import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import type { ChatRoomMemberFragment, ChatRoomMemberRowFragment } from "./member-list-panel.generated";

export type ListedMember = ChatRoomMemberFragment & Partial<ChatRoomMemberRowFragment>;
type MemberEdges = { node: ListedMember }[];
export type MembersChange = (members: MemberEdges) => MemberEdges;

type WithListedMembers<TRoom extends ChatRoom> = TRoom extends ChatRoom
  ? Omit<TRoom, "members"> & {
      members: { edges: MemberEdges; pageInfo: TRoom["members"]["pageInfo"] };
    }
  : never;
export type OpenChatRoom = WithListedMembers<ChatRoom>;

export function hasAnswers(member: ListedMember): boolean {
  return member.canRemove !== undefined;
}

export function addMembers(added: ListedMember[]): MembersChange {
  return (members) => [
    ...members.map((edge) => {
      const same = added.find(({ id }) => id === edge.node.id);
      return same && hasAnswers(same) && !hasAnswers(edge.node) ? { node: same } : edge;
    }),
    ...added
      .filter(({ id }) => !members.some(({ node }) => node.id === id))
      .map((node) => ({ node })),
  ];
}

export function removeMemberOf(userId: string): MembersChange {
  return (members) => members.filter(({ node }) => node.user.id !== userId);
}

export function setRoles(roles: Record<string, ChatRoomMemberFragment["role"]>): MembersChange {
  return (members) =>
    members.map((edge) => {
      const role = roles[edge.node.user.id];
      return role ? { ...edge, node: { ...edge.node, role } } : edge;
    });
}
