import type { ChatRoomMemberFragment } from "./member-list-panel.generated";

type MemberEdges = { node: ChatRoomMemberFragment }[];
export type MembersChange = (members: MemberEdges) => MemberEdges;

export function addMembers(added: ChatRoomMemberFragment[]): MembersChange {
  return (members) => [
    ...members,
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
