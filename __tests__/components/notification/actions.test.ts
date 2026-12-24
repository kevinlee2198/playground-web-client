import { describe, it, expect, vi } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { MutationErrorType } from "@/lib/graphql-result";
import { validateOperation } from "../../helpers/schema-contract";

const { mockAuthMutate } = vi.hoisted(() => ({ mockAuthMutate: vi.fn() }));

vi.mock("@/lib/graphql-request", () => ({ authMutate: mockAuthMutate }));

import { markNotificationsAsRead } from "@/components/notification/actions";

function mockMutateSuccess(
  key: string,
  typeName: string,
  fields: Record<string, unknown> = {},
) {
  mockAuthMutate.mockResolvedValueOnce({
    data: { [key]: { __typename: typeName, ...fields } },
  });
}

function mockMutateGraphqlError(message: string) {
  mockAuthMutate.mockResolvedValueOnce({
    data: {},
    errors: [{ message }],
  });
}

function mockMutateUnionError(
  key: string,
  errorTypeName: string,
  message: string,
) {
  mockAuthMutate.mockResolvedValueOnce({
    data: { [key]: { __typename: errorTypeName, message } },
  });
}

function mockMutateNetworkError() {
  mockAuthMutate.mockRejectedValueOnce(new Error("Network failure"));
}

describe("markNotificationsAsRead", () => {
  const mockNotifications = [
    {
      __typename: "NewFollowerNotification",
      id: "n1",
      isRead: true,
      createdDate: "2025-01-01",
      follower: { id: "1", username: "alice", displayName: "Alice" },
    },
    {
      __typename: "GameStartedNotification",
      id: "n2",
      isRead: true,
      createdDate: "2025-01-02",
      game: { id: "1", sportType: "BASKETBALL" },
    },
    {
      __typename: "AddedToGameNotification",
      id: "n3",
      isRead: true,
      createdDate: "2025-01-03",
      game: null,
      addedBy: { id: "2", username: "bob", displayName: "Bob" },
    },
  ];

  it("sends a mutation that validates against the schema and selects AddedToGameNotification", async () => {
    mockMutateSuccess("readNotifications", "ReadNotificationsResponse", {
      notifications: mockNotifications,
    });

    await markNotificationsAsRead(["n1", "n2", "n3"]);

    const callArg = mockAuthMutate.mock.calls[0][0] as Record<string, unknown>;
    expect(validateOperation("mutation", callArg)).toEqual([]);
    expect(jsonToGraphQLQuery({ mutation: callArg })).toContain(
      "... on AddedToGameNotification {",
    );
  });

  it("returns success with notifications on mark as read", async () => {
    mockMutateSuccess("readNotifications", "ReadNotificationsResponse", {
      notifications: mockNotifications,
    });

    const result = await markNotificationsAsRead(["n1", "n2"]);

    expect(result).toEqual({
      success: true,
      notifications: mockNotifications,
    });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
  });

  it("sends notification ids in mutation input", async () => {
    mockMutateSuccess("readNotifications", "ReadNotificationsResponse", {
      notifications: mockNotifications,
    });

    await markNotificationsAsRead(["n1", "n2"]);

    const callArg = mockAuthMutate.mock.calls[0][0] as Record<string, unknown>;
    const mutInput = (
      callArg.readNotifications as { __args: { input: { ids: string[] } } }
    ).__args.input;
    expect(mutInput).toEqual({ ids: ["n1", "n2"] });
  });

  it("handles single notification id", async () => {
    mockMutateSuccess("readNotifications", "ReadNotificationsResponse", {
      notifications: [mockNotifications[0]],
    });

    const result = await markNotificationsAsRead(["n1"]);

    expect(result.success).toBe(true);
    expect(result.notifications).toHaveLength(1);
  });

  it("returns empty array when notifications is null in response", async () => {
    mockMutateSuccess("readNotifications", "ReadNotificationsResponse", {
      notifications: null,
    });

    const result = await markNotificationsAsRead(["n1"]);

    expect(result).toEqual({
      success: true,
      notifications: [],
    });
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Unauthorized");

    const result = await markNotificationsAsRead(["n1"]);

    expect(result).toEqual({
      success: false,
      notifications: null,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Unauthorized",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("readNotifications", "NotificationNotFoundError", "Notification not found");

    const result = await markNotificationsAsRead(["n1"]);

    expect(result).toEqual({
      success: false,
      notifications: null,
      errorType: "NotificationNotFoundError",
      message: "Notification not found",
    });
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await markNotificationsAsRead(["n1"]);

    expect(result).toEqual({
      success: false,
      notifications: null,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to mark as read",
    });
  });
});
