"use server";

import type { UploadRejectionReason } from "@/graphql/enums.generated";
import { normalizeGameMedia } from "@/lib/game-media";
import {
  authorizationErrorFragment,
  errorFragment,
  gameMediaFragment,
  invalidInputErrorFragment,
  resourceFragment,
} from "@/lib/graphql-fragments";
import { authMutate } from "@/lib/graphql-request";
import { extractMutationResult, MutationErrorType } from "@/lib/graphql-result";
import type { GameMediaNode } from "@/lib/types/game-media";
import type { Resource, UploadHeader } from "@/lib/types/resource";
import { z } from "zod";

export type RequestUploadResult =
  | {
      success: true;
      uploadUrl: string;
      resourceId: string;
      uploadHeaders: UploadHeader[];
    }
  | {
      success: false;
      errorType: string;
      message: string;
      code: string | null;
      isAuthorizationError: boolean;
      retryAfterSeconds: number | null;
    };

export type ConfirmUploadResult =
  | { success: true; resource: Resource }
  | {
      success: false;
      errorType: string;
      message: string;
      rejectionReason: UploadRejectionReason | null;
    };

export type ConfirmGameMediaUploadResult =
  | { success: true; gameMedia: GameMediaNode }
  | {
      success: false;
      errorType: string;
      message: string;
      rejectionReason: UploadRejectionReason | null;
    };

interface DeleteResourceResult {
  success: boolean;
  errorType?: string;
  message?: string;
}

// zod's max() counts code points; the backend's @Size counts UTF-16 units, as .length does.
const uploadInputSchema = z.object({
  filename: z.string().min(1).refine((value) => value.length <= 255),
  mimeType: z.string().min(1).refine((value) => value.length <= 127),
  size: z.number().int().positive(),
});

async function requestUpload(
  filename: string,
  mimeType: string,
  size: number,
  context: Record<string, unknown>,
): Promise<RequestUploadResult> {
  try {
    const validated = uploadInputSchema.parse({ filename, mimeType, size });
    const response = await authMutate({
      requestUpload: {
        __args: {
          input: { ...validated, context },
        },
        __typename: true,
        __on: [
          {
            __typeName: "RequestUploadResponse",
            uploadUrl: true,
            resourceId: true,
            uploadHeaders: { name: true, value: true },
          },
          errorFragment,
          invalidInputErrorFragment,
          authorizationErrorFragment,
          { __typeName: "RateLimitedError", retryAfterSeconds: true },
        ],
      },
    });

    if (response.errors?.length > 0) {
      return {
        success: false,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: response.errors[0].message,
        code: null,
        isAuthorizationError: false,
        retryAfterSeconds: null,
      };
    }

    const result = extractMutationResult(response.data.requestUpload, "RequestUploadResponse");
    if (!result.success) {
      return {
        success: false,
        errorType: result.errorType,
        message: result.message,
        code: result.code,
        isAuthorizationError: result.isAuthorizationError,
        retryAfterSeconds: response.data.requestUpload.retryAfterSeconds ?? null,
      };
    }

    return {
      success: true,
      uploadUrl: result.data.uploadUrl,
      resourceId: result.data.resourceId,
      uploadHeaders: result.data.uploadHeaders,
    };
  } catch {
    return {
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to request upload",
      code: null,
      isAuthorizationError: false,
      retryAfterSeconds: null,
    };
  }
}

export async function requestProfilePictureUpload(
  filename: string,
  mimeType: string,
  size: number,
): Promise<RequestUploadResult> {
  return requestUpload(filename, mimeType, size, { userProfilePicture: { placeholder: true } });
}

export async function requestGameMediaUpload(
  filename: string,
  mimeType: string,
  size: number,
  gameId: string,
): Promise<RequestUploadResult> {
  return requestUpload(filename, mimeType, size, { gameMedia: { gameId } });
}

export async function requestChatMediaUpload(
  filename: string,
  mimeType: string,
  size: number,
  chatRoomId: string,
): Promise<RequestUploadResult> {
  return requestUpload(filename, mimeType, size, { chatMedia: { chatRoomId } });
}

export async function confirmUpload(
  resourceId: string,
): Promise<ConfirmUploadResult> {
  try {
    const response = await authMutate({
      confirmUpload: {
        __args: { input: { resourceId } },
        __typename: true,
        __on: [
          { __typeName: "ConfirmUploadResponse", resource: resourceFragment },
          errorFragment,
          { __typeName: "UploadRejectedError", reason: true },
        ],
      },
    });

    if (response.errors?.length > 0) {
      return {
        success: false,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: response.errors[0].message,
        rejectionReason: null,
      };
    }

    const result = extractMutationResult(response.data.confirmUpload, "ConfirmUploadResponse");
    if (!result.success) {
      return { ...result, rejectionReason: response.data.confirmUpload.reason ?? null };
    }

    return { success: true, resource: result.data.resource };
  } catch {
    return {
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to confirm upload",
      rejectionReason: null,
    };
  }
}

export async function confirmGameMediaUpload(
  resourceId: string,
): Promise<ConfirmGameMediaUploadResult> {
  try {
    const response = await authMutate({
      confirmGameMediaUpload: {
        __args: { input: { resourceId } },
        __typename: true,
        __on: [
          {
            __typeName: "ConfirmGameMediaUploadResponse",
            gameMedia: gameMediaFragment,
          },
          errorFragment,
          { __typeName: "UploadRejectedError", reason: true },
        ],
      },
    });

    if (response.errors?.length > 0) {
      return {
        success: false,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: response.errors[0].message,
        rejectionReason: null,
      };
    }

    const result = extractMutationResult(response.data.confirmGameMediaUpload, "ConfirmGameMediaUploadResponse");
    if (!result.success) {
      return { ...result, rejectionReason: response.data.confirmGameMediaUpload.reason ?? null };
    }

    return { success: true, gameMedia: normalizeGameMedia(result.data.gameMedia) };
  } catch {
    return {
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to confirm game media upload",
      rejectionReason: null,
    };
  }
}

export async function deleteResource(
  resourceId: string,
): Promise<DeleteResourceResult> {
  try {
    const response = await authMutate({
      deleteResource: {
        __args: { input: { resourceId } },
        __typename: true,
        __on: [
          { __typeName: "DeleteResourceResponse", id: true },
          errorFragment,
        ],
      },
    });

    if (response.errors?.length > 0) {
      return { success: false, errorType: MutationErrorType.GRAPHQL_ERROR, message: response.errors[0].message };
    }

    const result = extractMutationResult(response.data.deleteResource, "DeleteResourceResponse");
    if (!result.success) {
      return { success: false, errorType: result.errorType, message: result.message };
    }

    return { success: true };
  } catch {
    return { success: false, errorType: MutationErrorType.UNEXPECTED_ERROR, message: "Failed to delete resource" };
  }
}
