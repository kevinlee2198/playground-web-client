"use server";

import type { CreateGameSeriesInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  CreateWeeklyGameDocument,
  SetAlwaysInDocument,
  type SetAlwaysInMutationVariables,
} from "./actions.generated";

export async function createWeeklyGame(owner: Owner, input: CreateGameSeriesInput) {
  const outcome = await change(owner, CreateWeeklyGameDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function setAlwaysIn(owner: Owner, variables: SetAlwaysInMutationVariables) {
  const outcome = await change(owner, SetAlwaysInDocument, variables);
  if (outcome.kind === "worked") refresh();
  return outcome;
}
