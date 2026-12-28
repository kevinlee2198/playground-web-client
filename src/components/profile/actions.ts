"use server";

import type { UpdateUserInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  ApproveFollowRequestDocument,
  BlockUserDocument,
  CancelFollowRequestDocument,
  DeclineFollowRequestDocument,
  FollowUserDocument,
  RemoveFollowerDocument,
  UnblockUserDocument,
  UnfollowUserDocument,
  UpdateUserDocument,
} from "./actions.generated";

export async function followUser(owner: Owner, userId: string) {
  return change(owner, FollowUserDocument, { input: { userId } });
}

export async function unfollowUser(owner: Owner, userId: string) {
  return change(owner, UnfollowUserDocument, { input: { userId } });
}

export async function cancelFollowRequest(owner: Owner, requestId: string) {
  return change(owner, CancelFollowRequestDocument, { input: { requestId } });
}

export async function blockUser(owner: Owner, userId: string) {
  return change(owner, BlockUserDocument, { input: { userId } });
}

export async function unblockUser(owner: Owner, userId: string) {
  return change(owner, UnblockUserDocument, { input: { userId } });
}

export async function removeFollower(owner: Owner, userId: string) {
  const outcome = await change(owner, RemoveFollowerDocument, { input: { userId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function approveFollowRequest(owner: Owner, requestId: string) {
  const outcome = await change(owner, ApproveFollowRequestDocument, { input: { requestId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function declineFollowRequest(owner: Owner, requestId: string) {
  const outcome = await change(owner, DeclineFollowRequestDocument, { input: { requestId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function updateUser(owner: Owner, input: UpdateUserInput) {
  const outcome = await change(owner, UpdateUserDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
