"use server";

import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import {
  chatMessageNodeSelection,
  chatRoomInlineFragments,
  chatUserFragment,
  errorFragment,
} from "@/lib/graphql-fragments";
import { authMutate } from "@/lib/graphql-request";
import { extractMutationResult, MutationErrorType } from "@/lib/graphql-result";
import { CHAT_ROOM_NAME_MAX_LENGTH } from "@/lib/constants";
import { z } from "zod";

const createDirectMessageSchema = z.object({
  userId: z.string().min(1),
});

const createGroupChatSchema = z.object({
  name: z.string().min(1).max(CHAT_ROOM_NAME_MAX_LENGTH),
  userIds: z.array(z.string().min(1)).min(1),
});

const chatRoomListNodeSelection = {
  __typename: true,
  id: true,
  isRead: true,
  lastMessageDate: true,
  lastMessage: chatMessageNodeSelection,
  __on: chatRoomInlineFragments,
  members: {
    __args: { first: 10 },
    edges: {
      node: {
        user: chatUserFragment,
      },
    },
  },
};

/**
 * Create a direct message conversation with another user.
 * Idempotent: returns the existing DM if one already exists.
 */
export async function createDirectMessage(userId: string): Promise<{
  success: boolean;
  chatRoom?: ChatRoomNode;
  errorType?: string;
  message?: string;
}> {
  const parsed = createDirectMessageSchema.safeParse({ userId });
  if (!parsed.success) {
    return { success: false, errorType: MutationErrorType.VALIDATION_ERROR, message: parsed.error.issues[0].message };
  }

  try {
    const response = await authMutate({
      createDirectMessage: {
        __args: {
          input: { userId: parsed.data.userId },
        },
        __typename: true,
        __on: [
          { __typeName: "CreateDirectMessageResponse", chatRoom: chatRoomListNodeSelection },
          errorFragment,
        ],
      },
    });

    if (response.errors?.length > 0) {
      return { success: false, errorType: MutationErrorType.GRAPHQL_ERROR, message: response.errors[0].message };
    }

    const result = extractMutationResult(response.data.createDirectMessage, "CreateDirectMessageResponse");
    if (!result.success) return result;

    return { success: true, chatRoom: result.data.chatRoom };
  } catch (error) {
    console.error("Failed to create direct message:", error);
    return { success: false, errorType: MutationErrorType.UNEXPECTED_ERROR, message: "Failed to create direct message" };
  }
}

export async function createGroupChat(
  name: string,
  userIds: string[],
): Promise<{
  success: boolean;
  chatRoom?: ChatRoomNode;
  errorType?: string;
  message?: string;
}> {
  const parsed = createGroupChatSchema.safeParse({ name, userIds });
  if (!parsed.success) {
    return { success: false, errorType: MutationErrorType.VALIDATION_ERROR, message: parsed.error.issues[0].message };
  }

  try {
    const response = await authMutate({
      createGroupChat: {
        __args: {
          input: {
            name: parsed.data.name,
            userIds: parsed.data.userIds,
          },
        },
        __typename: true,
        __on: [
          { __typeName: "CreateGroupChatResponse", chatRoom: chatRoomListNodeSelection },
          errorFragment,
        ],
      },
    });

    if (response.errors?.length > 0) {
      return { success: false, errorType: MutationErrorType.GRAPHQL_ERROR, message: response.errors[0].message };
    }

    const result = extractMutationResult(response.data.createGroupChat, "CreateGroupChatResponse");
    if (!result.success) return result;

    return { success: true, chatRoom: result.data.chatRoom };
  } catch (error) {
    console.error("Failed to create group chat:", error);
    return { success: false, errorType: MutationErrorType.UNEXPECTED_ERROR, message: "Failed to create group chat" };
  }
}
