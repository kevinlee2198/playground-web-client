"use server";

import type { GameInvitationFragment } from "@/components/game/invite-users-dialog.generated";
import type { GameInvitationStatus } from "@/graphql/enums.generated";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import { change, type Owner } from "@/lib/graphql/change";
import { authRequest } from "@/lib/graphql/request";
import { refresh } from "next/cache";
import {
  AcceptGameInvitationDocument,
  CancelGameInvitationDocument,
  DeclineGameInvitationDocument,
  GameInvitationsDocument,
  SendGameInvitationsDocument,
} from "./game-invitations.generated";

export async function sendGameInvitations(owner: Owner, gameId: string, userIds: string[]) {
  const outcome = await change(owner, SendGameInvitationsDocument, { input: { gameId, userIds } });
  if (outcome.kind === "worked") refresh();
  return outcome;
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

/**
 * Load invitations for a game via the Game.invitations nested connection field.
 * Only managers (owner/editor) see results; non-managers get an empty connection.
 */
export async function loadGameInvitations(
  gameId: string,
  status?: GameInvitationStatus,
  first = 50,
  after?: string,
): Promise<{
  edges: Edge<GameInvitationFragment>[];
  pageInfo: ForwardPageInfo;
} | null> {
  try {
    const { data } = await authRequest(GameInvitationsDocument, {
      gameId,
      status,
      first,
      after,
    });
    return data?.game?.invitations ?? null;
  } catch (error) {
    console.error("Failed to load game invitations:", error);
    return null;
  }
}
