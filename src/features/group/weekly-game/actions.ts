"use server";

import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import { SetAlwaysInDocument, type SetAlwaysInMutationVariables } from "./actions.generated";

export async function setAlwaysIn(owner: Owner, variables: SetAlwaysInMutationVariables) {
  const outcome = await change(owner, SetAlwaysInDocument, variables);
  if (outcome.kind === "worked") refresh();
  return outcome;
}
