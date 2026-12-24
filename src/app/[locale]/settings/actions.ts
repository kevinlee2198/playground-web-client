"use server";

import { ProfileVisibility } from "@/graphql/enums.generated";
import { currentSession } from "@/lib/graphql/access-token";
import { MutationErrorType, type MutationError } from "@/lib/graphql-result";
import { authRequest } from "@/lib/graphql/request";
import { mutationResult } from "@/lib/graphql/result";
import { cache } from "react";
import { z } from "zod";
import {
  BlockedUsersDocument,
  type PreferencesFieldsFragment,
  UpdateUserPreferencesDocument,
  UserPreferencesDocument,
} from "./settings.generated";

const updatePreferencesSchema = z.object({
  profileVisibility: z.enum(ProfileVisibility).optional(),
  showGameHistory: z.boolean().optional(),
});

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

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

type UpdatePreferencesResult =
  | { success: true; preferences: PreferencesFieldsFragment }
  | MutationError;

function unexpectedError(message: string): MutationError {
  return {
    success: false,
    errorType: MutationErrorType.UNEXPECTED_ERROR,
    message,
    isAuthorizationError: false,
    field: null,
    code: null,
  };
}

export async function updatePreferences(
  input: UpdatePreferencesInput,
): Promise<UpdatePreferencesResult> {
  const session = await currentSession();
  if (!session?.user) return unexpectedError("Not authenticated");

  try {
    const result = mutationResult(
      await authRequest(UpdateUserPreferencesDocument, {
        input: updatePreferencesSchema.parse(input),
      }),
      "updateUserPreferences",
      "UpdateUserPreferencesResponse",
    );
    if (!result.success) {
      const { error: _error, ...failure } = result;
      return failure;
    }
    return { success: true, preferences: result.data.preferences };
  } catch {
    return unexpectedError("Failed to update preferences");
  }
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
