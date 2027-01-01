"use server";

import type {
  CreateGameSeriesInput,
  GameSeriesSkipDateInput,
  UpdateGameSeriesInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AddSkipDateDocument,
  ChangeWeeklyGameDocument,
  CreateWeeklyGameDocument,
  EndWeeklyGameDocument,
  type EndWeeklyGameMutationVariables,
  RemoveSkipDateDocument,
  SetAlwaysInDocument,
  type SetAlwaysInMutationVariables,
} from "./actions.generated";

export async function createWeeklyGame(owner: Owner, input: CreateGameSeriesInput) {
  const outcome = await change(owner, CreateWeeklyGameDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function changeWeeklyGame(owner: Owner, input: UpdateGameSeriesInput) {
  const outcome = await change(owner, ChangeWeeklyGameDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function addSkipDate(owner: Owner, input: GameSeriesSkipDateInput) {
  const outcome = await change(owner, AddSkipDateDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function removeSkipDate(owner: Owner, input: GameSeriesSkipDateInput) {
  const outcome = await change(owner, RemoveSkipDateDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function endWeeklyGame(owner: Owner, variables: EndWeeklyGameMutationVariables) {
  const outcome = await change(owner, EndWeeklyGameDocument, variables);
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function setAlwaysIn(owner: Owner, variables: SetAlwaysInMutationVariables) {
  const outcome = await change(owner, SetAlwaysInDocument, variables);
  if (outcome.kind === "worked") refresh();
  return outcome;
}
