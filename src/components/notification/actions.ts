"use server";

import { errorFragment, notificationInlineFragments } from "@/lib/graphql-fragments";
import { authMutate } from "@/lib/graphql-request";
import { extractMutationResult, MutationErrorType } from "@/lib/graphql-result";
import type { MarkNotificationsAsReadResult } from "@/lib/types/notification";

const notificationNodeSelection = {
  __typename: true,
  id: true,
  isRead: true,
  createdDate: true,
  __on: notificationInlineFragments,
};

export async function markNotificationsAsRead(
  ids: string[],
): Promise<MarkNotificationsAsReadResult> {
  try {
    const response = await authMutate({
      readNotifications: {
        __args: {
          input: { ids },
        },
        __typename: true,
        __on: [
          {
            __typeName: "ReadNotificationsResponse",
            notifications: notificationNodeSelection,
          },
          errorFragment,
        ],
      },
    });

    if (response.errors?.length > 0) {
      return {
        success: false,
        notifications: null,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: response.errors[0].message,
      };
    }

    const result = extractMutationResult(
      response.data.readNotifications,
      "ReadNotificationsResponse",
    );
    if (!result.success) {
      return {
        success: false,
        notifications: null,
        errorType: result.errorType,
        message: result.message,
      };
    }

    return {
      success: true,
      notifications: result.data.notifications ?? [],
    };
  } catch (error) {
    console.error("Failed to mark notifications as read:", error);
    return {
      success: false,
      notifications: null,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to mark as read",
    };
  }
}
