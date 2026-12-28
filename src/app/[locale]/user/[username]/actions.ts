"use server";

import { BIOGRAPHY_MAX_LENGTH } from "@/lib/constants";
import {
  errorFragment,
  invalidInputErrorFragment,
} from "@/lib/graphql-fragments";
import { authMutate } from "@/lib/graphql-request";
import { extractMutationResult, MutationErrorType } from "@/lib/graphql-result";
import { revalidatePath } from "next/cache";
import { z } from "zod";

interface UpdateUserResult {
  success: boolean;
  user?: { id: string; displayName: string; biography: string | null };
  errorType?: string;
  message?: string;
}

const updateUserSchema = z.object({
  displayName: z.string().min(1).max(50).optional(),
  biography: z.string().max(BIOGRAPHY_MAX_LENGTH).nullable().optional(),
});

export async function updateUser(
  input: z.infer<typeof updateUserSchema>,
): Promise<UpdateUserResult> {
  try {
    const validated = updateUserSchema.parse(input);
    const response = await authMutate({
      updateUser: {
        __args: { input: validated },
        __typename: true,
        __on: [
          {
            __typeName: "UpdateUserResponse",
            user: {
              id: true,
              displayName: true,
              biography: true,
            },
          },
          errorFragment,
          invalidInputErrorFragment,
        ],
      },
    });

    if (response.errors?.length > 0) {
      return {
        success: false,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: response.errors[0].message,
      };
    }

    const data = response.data?.updateUser;
    if (!data) {
      return {
        success: false,
        errorType: MutationErrorType.UNEXPECTED_ERROR,
        message: "Unexpected response",
      };
    }

    const result = extractMutationResult(data, "UpdateUserResponse");
    if (!result.success) return result;

    revalidatePath("/[locale]/user/[username]", "page");

    return { success: true, user: result.data.user };
  } catch {
    return {
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to update user",
    };
  }
}

