"use server";

import type { ReadChatRoomInput, SendChatMessageInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import {
  DeleteChatMessageDocument,
  ReadChatRoomDocument,
  SendChatMessageDocument,
  type SendChatMessageMutation,
  type SendChatMessageMutationVariables,
  UpdateChatMessageDocument,
} from "./actions.generated";

type AnswersStillGiven = {
  sendChatMessage: Exclude<
    SendChatMessageMutation["sendChatMessage"],
    { __typename: "UploadRejectedError" }
  >;
};

export async function sendMessage(owner: Owner, input: SendChatMessageInput) {
  const document = SendChatMessageDocument as TypedDocument<
    AnswersStillGiven,
    SendChatMessageMutationVariables
  >;
  return change(owner, document, { input });
}

export async function editMessage(owner: Owner, id: string, content: string) {
  return change(owner, UpdateChatMessageDocument, { input: { textMessage: { id, content } } });
}

export async function deleteMessage(owner: Owner, id: string) {
  return change(owner, DeleteChatMessageDocument, { input: { id } });
}

export async function markChatRoomRead(owner: Owner, input: ReadChatRoomInput) {
  return change(owner, ReadChatRoomDocument, { input });
}
