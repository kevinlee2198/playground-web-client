"use server";

import type {
  AddIndividualParticipantInput,
  AddTeamInstanceInput,
  AddUserToTeamInstanceInput,
  RemoveIndividualParticipantInput,
  RemoveTeamInstanceInput,
  RemoveUserFromTeamInstanceInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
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
import { refresh, revalidatePath } from "next/cache";
import {
  AddGameParticipantDocument,
  AddUserToTeamInstanceDocument,
  RemoveGameParticipantDocument,
  RemoveUserFromTeamInstanceDocument,
  UpdateGameParticipantsDocument,
} from "./game-participants.generated";

export async function addTeamParticipant(owner: Owner, input: AddTeamInstanceInput) {
  const outcome = await change(owner, AddGameParticipantDocument, { input: { teamInstance: input } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function addIndividualParticipant(owner: Owner, input: AddIndividualParticipantInput) {
  const outcome = await change(owner, AddGameParticipantDocument, { input: { individual: input } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function joinTeam(owner: Owner, input: AddUserToTeamInstanceInput) {
  const outcome = await change(owner, AddUserToTeamInstanceDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function leaveTeam(owner: Owner, input: RemoveUserFromTeamInstanceInput) {
  const outcome = await change(owner, RemoveUserFromTeamInstanceDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeTeamParticipant(owner: Owner, input: RemoveTeamInstanceInput) {
  const outcome = await change(owner, RemoveGameParticipantDocument, { input: { teamInstance: input } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeIndividualParticipant(owner: Owner, input: RemoveIndividualParticipantInput) {
  const outcome = await change(owner, RemoveGameParticipantDocument, { input: { individual: input } });
  if (outcome.kind === "worked") refresh();
  return outcome;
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
