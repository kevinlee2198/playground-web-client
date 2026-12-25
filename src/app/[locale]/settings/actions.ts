"use server";

import type { UpdateUserPreferencesInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import { UpdateUserPreferencesDocument } from "./settings.generated";

export async function updatePreferences(owner: Owner, input: UpdateUserPreferencesInput) {
  const outcome = await change(owner, UpdateUserPreferencesDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
