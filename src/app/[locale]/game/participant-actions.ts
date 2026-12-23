"use server";

import type {
  AddIndividualParticipantInput,
  AddTeamInstanceInput,
  AddUserToTeamInstanceInput,
  RemoveIndividualParticipantInput,
  RemoveTeamInstanceInput,
  RemoveUserFromTeamInstanceInput,
} from "@/graphql/inputs.generated";
import { authRequest } from "@/lib/graphql/request";
import {
  actionFailure,
  mutationResult,
  unexpectedFailure,
} from "@/lib/graphql/result";
import type {
  ParticipantActionResult,
  UpdateParticipantScoreEntry,
} from "@/lib/types/game";
import { revalidatePath } from "next/cache";
import {
  AddGameParticipantDocument,
  AddUserToTeamInstanceDocument,
  RemoveGameParticipantDocument,
  RemoveUserFromTeamInstanceDocument,
  UpdateGameParticipantsDocument,
} from "./game-participants.generated";

export async function addTeamParticipant(
  input: AddTeamInstanceInput,
): Promise<ParticipantActionResult> {
  try {
    const result = mutationResult(
      await authRequest(AddGameParticipantDocument, { input: { teamInstance: input } }),
      "addGameParticipant",
      "AddGameParticipantResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, participantId: result.data.participant.id };
  } catch (error) {
    console.error("Failed to add team participant:", error);
    return unexpectedFailure("Failed to add team participant");
  }
}

export async function addIndividualParticipant(
  input: AddIndividualParticipantInput,
): Promise<ParticipantActionResult> {
  try {
    const result = mutationResult(
      await authRequest(AddGameParticipantDocument, { input: { individual: input } }),
      "addGameParticipant",
      "AddGameParticipantResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true, participantId: result.data.participant.id };
  } catch (error) {
    console.error("Failed to add individual participant:", error);
    return unexpectedFailure("Failed to add individual participant");
  }
}

export async function joinTeam(
  input: AddUserToTeamInstanceInput,
): Promise<ParticipantActionResult> {
  try {
    const result = mutationResult(
      await authRequest(AddUserToTeamInstanceDocument, { input }),
      "addUserToTeamInstance",
      "AddUserToTeamInstanceResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to join team:", error);
    return unexpectedFailure("Failed to join team");
  }
}

export async function leaveTeam(
  input: RemoveUserFromTeamInstanceInput,
): Promise<ParticipantActionResult> {
  try {
    const result = mutationResult(
      await authRequest(RemoveUserFromTeamInstanceDocument, { input }),
      "removeUserFromTeamInstance",
      "RemoveUserFromTeamInstanceResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to leave team:", error);
    return unexpectedFailure("Failed to leave team");
  }
}

export async function removeTeamParticipant(
  input: RemoveTeamInstanceInput,
): Promise<ParticipantActionResult> {
  try {
    const result = mutationResult(
      await authRequest(RemoveGameParticipantDocument, { input: { teamInstance: input } }),
      "removeGameParticipant",
      "RemoveGameParticipantResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to remove team participant:", error);
    return unexpectedFailure("Failed to remove team participant");
  }
}

export async function removeIndividualParticipant(
  input: RemoveIndividualParticipantInput,
): Promise<ParticipantActionResult> {
  try {
    const result = mutationResult(
      await authRequest(RemoveGameParticipantDocument, { input: { individual: input } }),
      "removeGameParticipant",
      "RemoveGameParticipantResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to remove individual participant:", error);
    return unexpectedFailure("Failed to remove individual participant");
  }
}

export async function updateParticipantScores(
  entries: UpdateParticipantScoreEntry[],
): Promise<ParticipantActionResult> {
  try {
    const isTeam = entries[0]?.isTeam ?? true;
    const participants = entries.map(({ id, metadata }) => ({ id, metadata }));
    const result = mutationResult(
      await authRequest(UpdateGameParticipantsDocument, {
        input: isTeam
          ? { teamInstances: { teamInstances: participants } }
          : { individuals: { individuals: participants } },
      }),
      "updateGameParticipants",
      "UpdateGameParticipantsResponse",
    );
    if (!result.success) return actionFailure(result);

    revalidatePath("/[locale]/game/[id]", "page");
    return { success: true };
  } catch (error) {
    console.error("Failed to update participant scores:", error);
    return unexpectedFailure("Failed to update scores");
  }
}
