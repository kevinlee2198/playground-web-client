"use server";

import type { GameInvitationFragment } from "@/components/game/invite-users-dialog.generated";
import type { GameInvitationStatus } from "@/graphql/enums.generated";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import { authRequest } from "@/lib/graphql/request";
import {
  actionFailure,
  mutationResult,
  unexpectedFailure,
} from "@/lib/graphql/result";
import type {
  InvitationActionResult,
  SendInvitationsResult,
} from "@/lib/types/game-invitation";
import { revalidatePath } from "next/cache";
import {
  AcceptGameInvitationDocument,
  CancelGameInvitationDocument,
  DeclineGameInvitationDocument,
  GameInvitationsDocument,
  SendGameInvitationsDocument,
} from "./game-invitations.generated";

export async function sendGameInvitations(
  gameId: string,
  userIds: string[],
): Promise<SendInvitationsResult> {
  try {
    const result = mutationResult(
      await authRequest(SendGameInvitationsDocument, { input: { gameId, userIds } }),
      "sendGameInvitations",
      "SendGameInvitationsResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, results: result.data.results };
  } catch (error) {
    console.error("Failed to send game invitations:", error);
    return unexpectedFailure("Failed to send invitations");
  }
}

export async function acceptGameInvitation(
  invitationId: string,
): Promise<InvitationActionResult> {
  try {
    const result = mutationResult(
      await authRequest(AcceptGameInvitationDocument, { input: { invitationId } }),
      "acceptGameInvitation",
      "AcceptGameInvitationResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to accept game invitation:", error);
    return unexpectedFailure("Failed to accept invitation");
  }
}

export async function declineGameInvitation(
  invitationId: string,
): Promise<InvitationActionResult> {
  try {
    const result = mutationResult(
      await authRequest(DeclineGameInvitationDocument, { input: { invitationId } }),
      "declineGameInvitation",
      "DeclineGameInvitationResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to decline game invitation:", error);
    return unexpectedFailure("Failed to decline invitation");
  }
}

export async function cancelGameInvitation(
  invitationId: string,
): Promise<InvitationActionResult> {
  try {
    const result = mutationResult(
      await authRequest(CancelGameInvitationDocument, { input: { invitationId } }),
      "cancelGameInvitation",
      "CancelGameInvitationResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to cancel game invitation:", error);
    return unexpectedFailure("Failed to cancel invitation");
  }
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
