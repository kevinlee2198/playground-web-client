"use server";

import type { CreateGameSeriesInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  CreateWeeklyGameDocument,
  SetAlwaysInDocument,
  type SetAlwaysInMutationVariables,
} from "./actions.generated";

async function refreshed<TOutcome extends { kind: string }>(changing: Promise<TOutcome>) {
  const outcome = await changing;
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function createWeeklyGame(owner: Owner, input: CreateGameSeriesInput) {
  return refreshed(change(owner, CreateWeeklyGameDocument, { input }));
}

export async function setAlwaysIn(owner: Owner, variables: SetAlwaysInMutationVariables) {
  return refreshed(change(owner, SetAlwaysInDocument, variables));
}
