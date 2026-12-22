"use server";

import {
  EmailDigestFrequency,
  MeasurementUnit,
  ProfileVisibility,
  type SportType,
} from "@/graphql/enums.generated";
import { auth } from "@/lib/auth";
import { MutationErrorType, type MutationError } from "@/lib/graphql-result";
import { authRequest } from "@/lib/graphql/request";
import { mutationResult } from "@/lib/graphql/result";
import { headers } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import {
  BlockedUsersDocument,
  type PreferencesFieldsFragment,
  UpdateUserPreferencesDocument,
  UserPreferencesDocument,
} from "./settings.generated";

const updatePreferencesSchema = z.object({
  measurementUnit: z.enum(MeasurementUnit).optional(),
  notificationsEnabled: z.boolean().optional(),
  emailDigestFrequency: z.enum(EmailDigestFrequency).optional(),
  profileVisibility: z.enum(ProfileVisibility).optional(),
  showOnlineStatus: z.boolean().optional(),
  showGameHistory: z.boolean().optional(),
  showStatistics: z.boolean().optional(),
  preferredSports: z
    .array(z.custom<SportType>((value) => typeof value === "string"))
    .optional(),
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
  const session = await auth.api.getSession({ headers: await headers() });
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
