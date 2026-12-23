import type { Edge } from "@/lib/graphql-connection";
import type { ChatRoomMemberNode } from "@/lib/types/chat";

type MemberEdges = Edge<ChatRoomMemberNode>[];
export type MembersChange = (members: MemberEdges) => MemberEdges;

export function addMembers(added: ChatRoomMemberNode[]): MembersChange {
  return (members) => [
    ...members,
    ...added
      .filter(({ id }) => !members.some(({ node }) => node.id === id))
      .map((node) => ({ cursor: node.id, node })),
  ];
}

export function removeMemberOf(userId: string): MembersChange {
  return (members) => members.filter(({ node }) => node.user.id !== userId);
}

export function setRoles(roles: Record<string, ChatRoomMemberNode["role"]>): MembersChange {
  return (members) =>
    members.map((edge) => {
      const role = roles[edge.node.user.id];
      return role ? { ...edge, node: { ...edge.node, role } } : edge;
    });
}
