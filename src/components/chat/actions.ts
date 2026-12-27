"use server";

import type { ReadChatRoomInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { ReadChatRoomDocument } from "./actions.generated";

export async function markChatRoomRead(owner: Owner, input: ReadChatRoomInput) {
  return change(owner, ReadChatRoomDocument, { input });
}
