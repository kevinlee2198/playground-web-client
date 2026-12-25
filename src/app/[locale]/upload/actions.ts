"use server";

import type { UploadContextInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import { z } from "zod";
import {
  ConfirmGameMediaUploadDocument,
  ConfirmUploadDocument,
  DeleteResourceDocument,
  RequestUploadDocument,
} from "./upload.generated";

// zod's max() counts code points; the backend's @Size counts UTF-16 units, as .length does.
const uploadInputSchema = z.object({
  filename: z.string().min(1).refine((value) => value.length <= 255),
  mimeType: z.string().min(1).refine((value) => value.length <= 127),
  size: z.number().int().positive(),
});

type UploadInput = z.infer<typeof uploadInputSchema>;

async function requestUpload(owner: Owner, file: UploadInput, context: UploadContextInput) {
  return change(owner, RequestUploadDocument, {
    input: { ...uploadInputSchema.parse(file), context },
  });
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
