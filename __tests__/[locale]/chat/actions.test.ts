import { describe, it, expect, vi } from "vitest";
import { MutationErrorType } from "@/lib/graphql-result";

const { mockAuthMutate } = vi.hoisted(() => ({ mockAuthMutate: vi.fn() }));

vi.mock("@/lib/graphql-request", () => ({ authMutate: mockAuthMutate }));

import { createDirectMessage, createGroupChat } from "@/app/[locale]/chat/actions";
import { mutationErrorShape } from "../../helpers/mutation-error";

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

describe("createDirectMessage", () => {
  const mockChatRoom = {
    id: "dm1",
    __typename: "DirectMessageChatRoom",
    createdDate: "2025-01-01",
  };

  it("returns success with chatRoom on creation", async () => {
    mockMutateSuccess("createDirectMessage", "CreateDirectMessageResponse", {
      chatRoom: mockChatRoom,
    });

    const result = await createDirectMessage("1");

    expect(result).toEqual({ success: true, chatRoom: mockChatRoom });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
    expect(mockAuthMutate.mock.calls[0][0]).toMatchObject({
      createDirectMessage: { __args: { input: { userId: "1" } } },
    });
  });

  it("returns VALIDATION_ERROR when userId is empty without calling authMutate", async () => {
    const result = await createDirectMessage("");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.VALIDATION_ERROR,
      message: expect.any(String),
    });
    expect(mockAuthMutate).not.toHaveBeenCalled();
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Unauthorized");

    const result = await createDirectMessage("1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Unauthorized",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("createDirectMessage", "UserNotFoundError", "User not found");

    const result = await createDirectMessage("1");

    expect(result).toEqual(mutationErrorShape("UserNotFoundError", "User not found"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await createDirectMessage("1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to create direct message",
    });
  });
});

describe("createGroupChat", () => {
  const mockChatRoom = {
    id: "group1",
    __typename: "GroupChatRoom",
    createdDate: "2025-01-01",
  };

  it("returns success with chatRoom on creation", async () => {
    mockMutateSuccess("createGroupChat", "CreateGroupChatResponse", {
      chatRoom: mockChatRoom,
    });

    const result = await createGroupChat("My Group", ["1", "2"]);

    expect(result).toEqual({ success: true, chatRoom: mockChatRoom });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
    expect(mockAuthMutate.mock.calls[0][0]).toMatchObject({
      createGroupChat: { __args: { input: { name: "My Group", userIds: ["1", "2"] } } },
    });
  });

  it("returns VALIDATION_ERROR when name is empty without calling authMutate", async () => {
    const result = await createGroupChat("", ["1"]);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.VALIDATION_ERROR,
      message: expect.any(String),
    });
    expect(mockAuthMutate).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_ERROR when userIds array is empty without calling authMutate", async () => {
    const result = await createGroupChat("My Group", []);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.VALIDATION_ERROR,
      message: expect.any(String),
    });
    expect(mockAuthMutate).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_ERROR when a user id is empty without calling authMutate", async () => {
    const result = await createGroupChat("My Group", ["1", ""]);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.VALIDATION_ERROR,
      message: expect.any(String),
    });
    expect(mockAuthMutate).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_ERROR when name exceeds 100 chars without calling authMutate", async () => {
    const longName = "a".repeat(101);
    const result = await createGroupChat(longName, ["1"]);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.VALIDATION_ERROR,
      message: expect.any(String),
    });
    expect(mockAuthMutate).not.toHaveBeenCalled();
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Unauthorized");

    const result = await createGroupChat("My Group", ["1"]);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Unauthorized",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("createGroupChat", "ChatRoomCreationError", "Cannot create chat");

    const result = await createGroupChat("My Group", ["1"]);

    expect(result).toEqual(mutationErrorShape("ChatRoomCreationError", "Cannot create chat"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await createGroupChat("My Group", ["1"]);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to create group chat",
    });
  });
});
