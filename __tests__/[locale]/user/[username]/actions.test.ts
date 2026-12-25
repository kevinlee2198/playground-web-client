import { describe, it, expect, vi } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { MutationErrorType } from "@/lib/graphql-result";

const { mockAuthMutate } = vi.hoisted(() => ({
  mockAuthMutate: vi.fn(),
}));

vi.mock("@/lib/graphql-request", () => ({
  authMutate: mockAuthMutate,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import {
  followUser,
  unfollowUser,
  removeFollower,
  blockUser,
  unblockUser,
  updateUser,
} from "@/app/[locale]/user/[username]/actions";
import { mutationErrorShape } from "../../../helpers/mutation-error";
import { validateOperation } from "../../../helpers/schema-contract";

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

function getMutationInput(key: string): Record<string, unknown> {
  const callArg = mockAuthMutate.mock.calls[0][0] as Record<string, unknown>;
  return (callArg[key] as { __args: { input: Record<string, unknown> } }).__args.input;
}

const mockUserFollowData = {
  id: "2",
  viewerFollowsUser: true,
  userFollowsViewer: false,
  followerCount: 42,
  followingCount: 10,
};

describe("followUser", () => {
  it("returns success with user data on success", async () => {
    mockMutateSuccess("followUser", "FollowUserResponse", {
      user: mockUserFollowData,
    });

    const result = await followUser("2");

    expect(result).toEqual({ success: true, type: "followed", user: mockUserFollowData });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("passes userId in mutation input", async () => {
    mockMutateSuccess("followUser", "FollowUserResponse", {
      user: mockUserFollowData,
    });

    await followUser("123");

    const mutInput = getMutationInput("followUser");
    expect(mutInput).toEqual({ userId: "123" });
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Unauthorized");

    const result = await followUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Unauthorized",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("followUser", "CannotFollowSelfError", "Cannot follow yourself");

    const result = await followUser("2");

    expect(result).toEqual({
      success: false,
      errorType: "CannotFollowSelfError",
      message: "Cannot follow yourself",
    });
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await followUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to follow user",
    });
  });
});

describe("unfollowUser", () => {
  const unfollowUserData = {
    ...mockUserFollowData,
    viewerFollowsUser: false,
    followerCount: 41,
  };

  it("returns success with user data and wasMutualFollow on success", async () => {
    mockMutateSuccess("unfollowUser", "UnfollowUserResponse", {
      user: unfollowUserData,
      wasMutualFollow: true,
    });

    const result = await unfollowUser("2");

    expect(result).toEqual({ success: true, user: unfollowUserData, wasMutualFollow: true });
  });

  it("passes userId in mutation input", async () => {
    mockMutateSuccess("unfollowUser", "UnfollowUserResponse", {
      user: unfollowUserData,
      wasMutualFollow: false,
    });

    await unfollowUser("456");

    const mutInput = getMutationInput("unfollowUser");
    expect(mutInput).toEqual({ userId: "456" });
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Not following");

    const result = await unfollowUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Not following",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("unfollowUser", "NotFollowingError", "You are not following this user");

    const result = await unfollowUser("2");

    expect(result).toEqual(mutationErrorShape("NotFollowingError", "You are not following this user"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await unfollowUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to unfollow user",
    });
  });
});

describe("removeFollower", () => {
  it("returns success with userId on success", async () => {
    mockMutateSuccess("removeFollower", "RemoveFollowerResponse", {
      userId: "3",
    });

    const result = await removeFollower("3");

    expect(result).toEqual({ success: true, userId: "3" });
  });

  it("passes userId in mutation input", async () => {
    mockMutateSuccess("removeFollower", "RemoveFollowerResponse", {
      userId: "789",
    });

    await removeFollower("789");

    const mutInput = getMutationInput("removeFollower");
    expect(mutInput).toEqual({ userId: "789" });
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("User not found");

    const result = await removeFollower("3");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "User not found",
    });
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("removeFollower", "NotFollowerError", "User is not a follower");

    const result = await removeFollower("3");

    expect(result).toEqual(mutationErrorShape("NotFollowerError", "User is not a follower"));
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await removeFollower("3");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to remove follower",
    });
  });
});

describe("blockUser", () => {
  it("returns success with userId on success", async () => {
    mockMutateSuccess("blockUser", "BlockUserResponse", {
      userId: "2",
    });

    const result = await blockUser("2");

    expect(result).toEqual({ success: true, userId: "2" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("passes userId in mutation input", async () => {
    mockMutateSuccess("blockUser", "BlockUserResponse", {
      userId: "789",
    });

    await blockUser("789");

    const mutInput = getMutationInput("blockUser");
    expect(mutInput).toEqual({ userId: "789" });
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("User not found");

    const result = await blockUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "User not found",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("blockUser", "CannotBlockSelfError", "Cannot block yourself");

    const result = await blockUser("2");

    expect(result).toEqual(mutationErrorShape("CannotBlockSelfError", "Cannot block yourself"));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await blockUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to block user",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("unblockUser", () => {
  it("returns success with userId on success", async () => {
    mockMutateSuccess("unblockUser", "UnblockUserResponse", {
      userId: "2",
    });

    const result = await unblockUser("2");

    expect(result).toEqual({ success: true, userId: "2" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("passes userId in mutation input", async () => {
    mockMutateSuccess("unblockUser", "UnblockUserResponse", {
      userId: "999",
    });

    await unblockUser("999");

    const mutInput = getMutationInput("unblockUser");
    expect(mutInput).toEqual({ userId: "999" });
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("User not found");

    const result = await unblockUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "User not found",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns union error type on mutation error", async () => {
    mockMutateUnionError("unblockUser", "UserNotBlockedError", "User is not blocked");

    const result = await unblockUser("2");

    expect(result).toEqual(mutationErrorShape("UserNotBlockedError", "User is not blocked"));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await unblockUser("2");

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to unblock user",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("updateUser", () => {
  const mockUser = { id: "1", displayName: "Alice", biography: "Hello" };

  it("returns success with user data on success", async () => {
    mockMutateSuccess("updateUser", "UpdateUserResponse", {
      user: mockUser,
    });

    const result = await updateUser({ displayName: "Alice" });

    expect(result).toEqual({ success: true, user: mockUser });
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/user/[username]", "page");
  });

  it("sends only displayName when only displayName provided (PATCH semantics)", async () => {
    mockMutateSuccess("updateUser", "UpdateUserResponse", {
      user: mockUser,
    });

    await updateUser({ displayName: "New Name" });

    const mutInput = getMutationInput("updateUser");
    expect(mutInput).toEqual({ displayName: "New Name" });
    expect(mutInput).not.toHaveProperty("biography");
  });

  it("sends only biography when only biography provided (PATCH semantics)", async () => {
    mockMutateSuccess("updateUser", "UpdateUserResponse", {
      user: { ...mockUser, biography: "Updated bio" },
    });

    await updateUser({ biography: "Updated bio" });

    const mutInput = getMutationInput("updateUser");
    expect(mutInput).toEqual({ biography: "Updated bio" });
    expect(mutInput).not.toHaveProperty("displayName");
  });

  it("sends null biography to clear the value (PATCH semantics)", async () => {
    mockMutateSuccess("updateUser", "UpdateUserResponse", {
      user: { ...mockUser, biography: null },
    });

    await updateUser({ biography: null });

    const mutInput = getMutationInput("updateUser");
    expect(mutInput).toHaveProperty("biography", null);
  });

  it("reports a rejected value as a failure", async () => {
    mockMutateSuccess("updateUser", "InvalidInputError", {
      message: "This field cannot be cleared.",
      field: "displayName",
      code: "NULL_NOT_ALLOWED",
    });

    const result = await updateUser({ displayName: "Alice" });

    expect(result).toEqual({
      ...mutationErrorShape("InvalidInputError", "This field cannot be cleared."),
      field: "displayName",
      code: "NULL_NOT_ALLOWED",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("selects Error and InvalidInputError on the result", async () => {
    mockMutateSuccess("updateUser", "UpdateUserResponse", { user: mockUser });

    await updateUser({ displayName: "Alice", biography: "Bio" });

    const captured = mockAuthMutate.mock.calls[0][0];
    expect(validateOperation("mutation", captured)).toEqual([]);
    const text = jsonToGraphQLQuery({ mutation: captured });
    expect(text).toContain("... on Error { message }");
    expect(text).toContain("... on InvalidInputError { field code }");
  });

  it("returns GRAPHQL_ERROR on top-level errors", async () => {
    mockMutateGraphqlError("Unauthorized");

    const result = await updateUser({ displayName: "Alice" });

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Unauthorized",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns UNEXPECTED_ERROR when data.updateUser is null", async () => {
    mockAuthMutate.mockResolvedValueOnce({
      data: { updateUser: null },
    });

    const result = await updateUser({ displayName: "Alice" });

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Unexpected response",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns UNEXPECTED_ERROR on network failure", async () => {
    mockMutateNetworkError();

    const result = await updateUser({ displayName: "Alice" });

    expect(result).toEqual({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to update user",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

