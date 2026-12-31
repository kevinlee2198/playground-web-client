"use server";

import type {
  SendGameInvitationsInput,
  WithdrawGameInvitationsInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  SendGameInvitationsDocument,
  WithdrawGameInvitationsDocument,
} from "./game-invitations.generated";

export async function sendGameInvitations(owner: Owner, input: SendGameInvitationsInput) {
  const outcome = await change(owner, SendGameInvitationsDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function withdrawGameInvitations(owner: Owner, input: WithdrawGameInvitationsInput) {
  const outcome = await change(owner, WithdrawGameInvitationsDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
