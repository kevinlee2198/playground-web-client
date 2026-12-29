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
import { refresh } from "next/cache";
import {
  AddGameParticipantDocument,
  AddUserToTeamInstanceDocument,
  RemoveGameParticipantDocument,
  RemoveUserFromTeamInstanceDocument,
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
