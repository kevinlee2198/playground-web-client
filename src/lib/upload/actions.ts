"use server";

import type { RequestUploadInput, UploadContextInput } from "@/graphql/inputs.generated";
import { change, type ChangeError, type Outcome, type Owner } from "@/lib/graphql/change";
import type { UploadTarget } from "@/lib/upload/upload-file";
import { refresh } from "next/cache";
import {
  ConfirmGameMediaUploadDocument,
  ConfirmUploadDocument,
  DeleteResourceDocument,
  RequestUploadDocument,
} from "./upload.generated";

type UploadInput = Omit<RequestUploadInput, "context">;

async function requestUpload(
  owner: Owner,
  file: UploadInput,
  context: UploadContextInput,
): Promise<Outcome<UploadTarget, ChangeError>> {
  const outcome = await change(owner, RequestUploadDocument, { input: { ...file, context } });
  if (outcome.kind !== "worked") return outcome;

  const { data } = outcome;
  return data.__typename === "RequestUploadResponse"
    ? { kind: "worked", data }
    : { kind: "failed" };
}

export async function requestProfilePictureUpload(owner: Owner, file: UploadInput) {
  return requestUpload(owner, file, { userProfilePicture: { placeholder: true } });
}

export async function requestGameMediaUpload(owner: Owner, file: UploadInput, gameId: string) {
  return requestUpload(owner, file, { gameMedia: { gameId } });
}

export async function requestChatMediaUpload(owner: Owner, file: UploadInput, chatRoomId: string) {
  return requestUpload(owner, file, { chatMedia: { chatRoomId } });
}

export async function confirmUpload(owner: Owner, resourceId: string) {
  const outcome = await change(owner, ConfirmUploadDocument, { input: { resourceId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function confirmGameMediaUpload(owner: Owner, resourceId: string) {
  const outcome = await change(owner, ConfirmGameMediaUploadDocument, { input: { resourceId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function deleteResource(owner: Owner, resourceId: string) {
  const outcome = await change(owner, DeleteResourceDocument, { input: { resourceId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
