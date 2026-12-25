"use server";

import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AcceptGameInvitationDocument,
  CancelGameInvitationDocument,
  DeclineGameInvitationDocument,
  SendGameInvitationsDocument,
} from "./game-invitations.generated";

export async function sendGameInvitations(owner: Owner, gameId: string, userIds: string[]) {
  return change(owner, SendGameInvitationsDocument, { input: { gameId, userIds } });
}

export async function acceptGameInvitation(owner: Owner, invitationId: string) {
  const outcome = await change(owner, AcceptGameInvitationDocument, { input: { invitationId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function declineGameInvitation(owner: Owner, invitationId: string) {
  const outcome = await change(owner, DeclineGameInvitationDocument, { input: { invitationId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function cancelGameInvitation(owner: Owner, invitationId: string) {
  const outcome = await change(owner, CancelGameInvitationDocument, { input: { invitationId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
