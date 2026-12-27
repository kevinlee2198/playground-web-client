import { describe, it, expect, vi } from "vitest";
import { ChatRoomRole } from "@/graphql/enums.generated";
import { MutationErrorType } from "@/lib/graphql-result";

const { mockAuthMutate } = vi.hoisted(() => ({ mockAuthMutate: vi.fn() }));

vi.mock("@/lib/graphql-request", () => ({ authMutate: mockAuthMutate }));

import {
  createDirectMessage,
  createGroupChat,
  addMember,
  updateMemberRole,
  leaveChat,
  removeMember,
} from "@/app/[locale]/chat/actions";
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

describe("addMember", () => {
  const mockMember = {
    id: "m1",
    user: { id: "1", username: "alice" },
    role: "MEMBER",
    joinedDate: "2025-01-01",
  };

  it("returns success with member on add", async () => {
    mockMutateSuccess("addChatRoomMember", "AddChatRoomMemberResponse", {
      member: mockMember,
    });

    const result = await addMember("room1", "1");

    expect(result).toEqual({ success: true, member: mockMember });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Not authorized");

    const result = await addMember("room1", "1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Not authorized",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("addChatRoomMember", "UserAlreadyMemberError", "User is already a member");

    const result = await addMember("room1", "1");

    expect(result).toEqual(mutationErrorShape("UserAlreadyMemberError", "User is already a member"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await addMember("room1", "1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to add member",
    });
  });
});

describe("updateMemberRole", () => {
  it("returns success on role update", async () => {
    mockMutateSuccess("updateChatRoomMemberRole", "UpdateChatRoomMemberRoleResponse", {
      member: { id: "m1", role: "ADMIN" },
    });

    const result = await updateMemberRole("room1", "1", ChatRoomRole.ADMIN);

    expect(result).toEqual({ success: true });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
  });

  it("sends role as EnumType in mutation input", async () => {
    mockMutateSuccess("updateChatRoomMemberRole", "UpdateChatRoomMemberRoleResponse", {
      member: { id: "m1", role: "ADMIN" },
    });

    await updateMemberRole("room1", "1", ChatRoomRole.ADMIN);

    const callArg = mockAuthMutate.mock.calls[0][0] as Record<string, unknown>;
    const roleInput = (
      callArg.updateChatRoomMemberRole as { __args: { input: Record<string, unknown> } }
    ).__args.input.role;
    expect(typeof roleInput).toBe("object");
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Unauthorized");

    const result = await updateMemberRole("room1", "1", ChatRoomRole.ADMIN);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Unauthorized",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("updateChatRoomMemberRole", "MemberNotFoundError", "Member not found");

    const result = await updateMemberRole("room1", "1", ChatRoomRole.ADMIN);

    expect(result).toEqual(mutationErrorShape("MemberNotFoundError", "Member not found"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await updateMemberRole("room1", "1", ChatRoomRole.ADMIN);

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to update role",
    });
  });
});

describe("leaveChat", () => {
  it("returns success on leaving chat", async () => {
    mockMutateSuccess("leaveChatRoom", "LeaveChatRoomResponse", { chatRoomId: "room1" });

    const result = await leaveChat("room1");

    expect(result).toEqual({ success: true });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Not a member");

    const result = await leaveChat("room1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Not a member",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("leaveChatRoom", "ChatRoomNotFoundError", "Chat room not found");

    const result = await leaveChat("room1");

    expect(result).toEqual(mutationErrorShape("ChatRoomNotFoundError", "Chat room not found"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await leaveChat("room1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to leave chat",
    });
  });
});

describe("removeMember", () => {
  it("returns success on member removal", async () => {
    mockMutateSuccess("removeChatRoomMember", "RemoveChatRoomMemberResponse", {
      chatRoomId: "room1",
      userId: "1",
    });

    const result = await removeMember("room1", "1");

    expect(result).toEqual({ success: true });
    expect(mockAuthMutate).toHaveBeenCalledOnce();
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Forbidden");

    const result = await removeMember("room1", "1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Forbidden",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("removeChatRoomMember", "MemberNotFoundError", "Member not found");

    const result = await removeMember("room1", "1");

    expect(result).toEqual(mutationErrorShape("MemberNotFoundError", "Member not found"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await removeMember("room1", "1");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to remove member",
    });
  });
});
