"use server";

import { AccountState } from "@/graphql/enums.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import { OpenAccountDocument } from "./open-account.generated";

export async function openAccount(owner: Owner, birthDate: string) {
  const outcome = await change(owner, OpenAccountDocument, { input: { birthDate } });
  if (outcome.kind === "worked" && outcome.data.account.state === AccountState.ACTIVE) refresh();
  return outcome;
}
