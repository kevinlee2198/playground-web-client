"use server";

import { change, type Owner } from "@/lib/graphql/change";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import {
  BlockUserDocument,
  CancelFollowRequestDocument,
  FollowUserDocument,
  type FollowUserMutation,
  type FollowUserMutationVariables,
  UnfollowUserDocument,
} from "./actions.generated";

type AnswersStillGiven = {
  followUser: Exclude<
    FollowUserMutation["followUser"],
    { __typename: "FollowRequestAlreadyExistsError" }
  >;
};

export async function followUser(owner: Owner, userId: string) {
  const document = FollowUserDocument as TypedDocument<
    AnswersStillGiven,
    FollowUserMutationVariables
  >;
  return change(owner, document, { input: { userId } });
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
