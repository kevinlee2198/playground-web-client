"use server";

import type {
  AddAthleteInput,
  AddSideInput,
  MoveAthleteInput,
  RemoveAthletesInput,
  RemoveSideInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AddAthleteDocument,
  AddSideDocument,
  MoveAthleteDocument,
  RemoveAthletesDocument,
  RemoveSideDocument,
} from "./game-participants.generated";

export async function addSide(owner: Owner, input: AddSideInput) {
  const outcome = await change(owner, AddSideDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function addAthlete(owner: Owner, input: AddAthleteInput) {
  const outcome = await change(owner, AddAthleteDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function moveAthlete(owner: Owner, input: MoveAthleteInput) {
  const outcome = await change(owner, MoveAthleteDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeAthletes(owner: Owner, input: RemoveAthletesInput) {
  const outcome = await change(owner, RemoveAthletesDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeSide(owner: Owner, input: RemoveSideInput) {
  const outcome = await change(owner, RemoveSideDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
