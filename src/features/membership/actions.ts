"use server";

import type { MemberRole } from "@/graphql/enums.generated";
import type { CommunityRefInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AddMemberDocument,
  ChangeMemberRoleDocument,
  InviteMembersDocument,
  LeaveCommunityDocument,
  RemoveMemberDocument,
  RenameMemberDocument,
  type AddMemberMutationVariables,
} from "./actions.generated";

export async function addMember(owner: Owner, member: AddMemberMutationVariables) {
  const outcome = await change(owner, AddMemberDocument, member);
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function renameMember(owner: Owner, memberId: string, name: string) {
  const outcome = await change(owner, RenameMemberDocument, { memberId, name });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function changeMemberRole(owner: Owner, memberId: string, role: MemberRole) {
  const outcome = await change(owner, ChangeMemberRoleDocument, { memberId, role });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeMember(owner: Owner, memberId: string) {
  const outcome = await change(owner, RemoveMemberDocument, { memberId });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function inviteMembers(
  owner: Owner,
  community: CommunityRefInput,
  userIds: string[],
) {
  return change(owner, InviteMembersDocument, { in: community, userIds });
}

export async function leaveCommunity(owner: Owner, community: CommunityRefInput) {
  const outcome = await change(owner, LeaveCommunityDocument, { in: community });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
