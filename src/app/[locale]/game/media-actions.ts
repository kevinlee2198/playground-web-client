"use server";

import { normalizeGameMedia } from "@/lib/game-media";
import { authRequest } from "@/lib/graphql/request";
import {
  actionFailure,
  mutationResult,
  mutationUnion,
  unexpectedFailure,
} from "@/lib/graphql/result";
import type {
  AddGameMediaLinkActionResult,
  DeleteGameMediaActionResult,
  ResolveUrlActionResult,
} from "@/lib/types/game-media";
import {
  AddGameMediaLinkDocument,
  DeleteGameMediaDocument,
  ResolveUrlDocument,
  type ResolveUrlQuery,
} from "./game-media.generated";

type LinkError = Exclude<
  ResolveUrlQuery["resolveUrl"],
  { __typename: "ResolveUrlResponse" }
>;

function linkFailure(error: LinkError) {
  const failure = {
    success: false,
    errorType: error.__typename,
    message: error.message,
  };
  switch (error.__typename) {
    case "DuplicateMediaError":
      return { ...failure, existingGameMediaId: error.existingGameMediaId };
    case "UrlResolutionError":
      return { ...failure, errorCode: error.errorCode };
    case "RateLimitedError":
      return { ...failure, retryAfterSeconds: error.retryAfterSeconds };
    default:
      return failure;
  }
}

export async function resolveUrl(
  url: string,
  gameId: string,
): Promise<ResolveUrlActionResult> {
  try {
    const result = mutationUnion(
      await authRequest(ResolveUrlDocument, { input: { url, gameId } }),
      "resolveUrl",
    );
    if (!result.success) return actionFailure(result);

    const { union } = result;
    return union.__typename === "ResolveUrlResponse"
      ? { success: true, data: union }
      : linkFailure(union);
  } catch (error) {
    console.error("Failed to resolve URL:", error);
    return unexpectedFailure("Failed to resolve URL");
  }
}

export async function addGameMediaLink(
  url: string,
  gameId: string,
): Promise<AddGameMediaLinkActionResult> {
  try {
    const result = mutationUnion(
      await authRequest(AddGameMediaLinkDocument, { input: { url, gameId } }),
      "addGameMediaLink",
    );
    if (!result.success) return actionFailure(result);

    const { union } = result;
    return union.__typename === "AddGameMediaLinkResponse"
      ? { success: true, gameMedia: normalizeGameMedia(union.gameMedia) }
      : linkFailure(union);
  } catch (error) {
    console.error("Failed to add game media link:", error);
    return unexpectedFailure("Failed to add media link");
  }
}

export async function deleteGameMedia(
  id: string,
): Promise<DeleteGameMediaActionResult> {
  try {
    const result = mutationResult(
      await authRequest(DeleteGameMediaDocument, { input: { id } }),
      "deleteGameMedia",
      "DeleteGameMediaResponse",
    );
    return result.success ? { success: true } : actionFailure(result);
  } catch (error) {
    console.error("Failed to delete game media:", error);
    return unexpectedFailure("Failed to delete media");
  }
}
