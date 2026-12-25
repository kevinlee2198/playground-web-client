"use server";

import type { UpdateUserPreferencesInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { authRequest } from "@/lib/graphql/request";
import { refresh } from "next/cache";
import { cache } from "react";
import {
  BlockedUsersDocument,
  type PreferencesFieldsFragment,
  UpdateUserPreferencesDocument,
  UserPreferencesDocument,
} from "./settings.generated";

export const loadUserPreferences = cache(
  async (): Promise<PreferencesFieldsFragment | null> => {
    try {
      const response = await authRequest(UserPreferencesDocument);
      return response.data?.me.preferences ?? null;
    } catch (error) {
      console.error("Failed to load user preferences:", error);
      return null;
    }
  },
);

export async function updatePreferences(owner: Owner, input: UpdateUserPreferencesInput) {
  const outcome = await change(owner, UpdateUserPreferencesDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function loadBlockedUsers(first: number, after?: string) {
  try {
    const response = await authRequest(BlockedUsersDocument, { first, after });
    return response.data?.blockedUsers ?? null;
  } catch (error) {
    console.error("Failed to load blocked users:", error);
    return null;
  }
}
