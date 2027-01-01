"use server";

import type { CreateGroupInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  CloseGroupDocument,
  CreateGroupDocument,
  LeaveGroupDocument,
  RenameGroupDocument,
} from "./actions.generated";

export async function createGroup(owner: Owner, input: CreateGroupInput) {
  const outcome = await change(owner, CreateGroupDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function renameGroup(owner: Owner, groupId: string, name: string) {
  const outcome = await change(owner, RenameGroupDocument, { input: { groupId, name } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function closeGroup(owner: Owner, groupId: string) {
  const outcome = await change(owner, CloseGroupDocument, { groupId });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function leaveGroup(owner: Owner, groupId: string) {
  return change(owner, LeaveGroupDocument, { input: { groupId } });
}
