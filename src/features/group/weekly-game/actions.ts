"use server";

import type { CreateGameSeriesInput, UpdateGameSeriesInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  ChangeWeeklyGameDocument,
  CreateWeeklyGameDocument,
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

export async function setAlwaysIn(owner: Owner, variables: SetAlwaysInMutationVariables) {
  const outcome = await change(owner, SetAlwaysInDocument, variables);
  if (outcome.kind === "worked") refresh();
  return outcome;
}
