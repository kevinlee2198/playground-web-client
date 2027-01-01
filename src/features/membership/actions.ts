"use server";

import type { MemberRole } from "@/graphql/enums.generated";
import type { CommunityRefInput, InviteLinkPlaceInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AcceptInvitationDocument,
  AddMemberDocument,
  ChangeMemberRoleDocument,
  DeclineInvitationDocument,
  InviteMembersDocument,
  JoinByLinkDocument,
  LeaveCommunityDocument,
  RemoveMemberDocument,
  RenameMemberDocument,
  RevokeInviteLinkDocument,
  ShareInviteLinkDocument,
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

export async function shareInviteLink(owner: Owner, place: InviteLinkPlaceInput) {
  return change(owner, ShareInviteLinkDocument, { in: place });
}

export async function revokeInviteLink(owner: Owner, linkId: string) {
  return change(owner, RevokeInviteLinkDocument, { linkId });
}

export async function joinByLink(owner: Owner, token: string, asCaptain: boolean) {
  return change(owner, JoinByLinkDocument, { token, asCaptain });
}

export async function acceptInvitation(owner: Owner, invitationId: string) {
  const outcome = await change(owner, AcceptInvitationDocument, { invitationId });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function declineInvitation(owner: Owner, invitationId: string) {
  return change(owner, DeclineInvitationDocument, { invitationId });
}

export async function leaveCommunity(owner: Owner, community: CommunityRefInput) {
  const outcome = await change(owner, LeaveCommunityDocument, { in: community });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
