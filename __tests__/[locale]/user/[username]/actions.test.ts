import { describe, it, expect, vi } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { MutationErrorType } from "@/lib/graphql-result";

const { mockAuthMutate, mockAuthQuery } = vi.hoisted(() => ({
  mockAuthMutate: vi.fn(),
  mockAuthQuery: vi.fn(),
}));

vi.mock("@/lib/graphql-request", () => ({
  authMutate: mockAuthMutate,
  authQuery: mockAuthQuery,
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
  loadFollowers,
  loadFollowing,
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

const followListUser = {
  id: "10",
  username: "followeruser",
  displayName: "Follower",
  profilePicture: null,
  viewerFollowsUser: false,
  userFollowsViewer: true,
  viewerSentFollowRequest: null,
};

describe("loadFollowers", () => {
  it("returns the page of followers", async () => {
    mockAuthQuery.mockResolvedValueOnce({
      data: {
        user: {
          followers: {
            edges: [{ node: { id: "fr-1", follower: followListUser } }],
            pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
          },
        },
      },
    });

    const result = await loadFollowers("100");

    expect(result).toEqual({
      status: "loaded",
      items: [{ id: "fr-1", user: followListUser }],
      nextCursor: "cursor-1",
    });
  });

  it("returns private when the list is hidden from the viewer", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: { followers: null } } });

    const result = await loadFollowers("100");

    expect(result).toEqual({ status: "private" });
  });

  it("returns unavailable when the user is gone", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: null } });

    const result = await loadFollowers("100");

    expect(result).toEqual({ status: "unavailable" });
  });

  it.each([
    ["an empty user id", "", undefined],
    ["an empty cursor", "100", ""],
  ])("returns an error without asking the server for %s", async (_, userId, after) => {
    const result = await loadFollowers(userId, after);

    expect(result).toEqual({ status: "error" });
    expect(mockAuthQuery).not.toHaveBeenCalled();
  });

  it("returns unavailable when the account no longer exists", async () => {
    mockAuthQuery.mockResolvedValueOnce({
      data: { user: null },
      errors: [{ message: "User not found", extensions: { classification: "NOT_FOUND" } }],
    });

    const result = await loadFollowers("100");

    expect(result).toEqual({ status: "unavailable" });
  });

  it("returns an error on a GraphQL error", async () => {
    mockAuthQuery.mockResolvedValueOnce({
      data: null,
      errors: [{ message: "Unauthorized" }],
    });

    const result = await loadFollowers("100");

    expect(result).toEqual({ status: "error" });
  });

  it("returns an error on a network error", async () => {
    mockAuthQuery.mockRejectedValueOnce(new Error("Network failure"));

    const result = await loadFollowers("100");

    expect(result).toEqual({ status: "error" });
  });

  it("asks for the user by id, with the cursor when given, in a query the schema accepts", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: { followers: null } } });

    await loadFollowers("100", "some-cursor");

    const callArg = mockAuthQuery.mock.calls[0][0] as Record<string, unknown>;
    const userQuery = callArg.user as {
      __args: { input: { id: string } };
      followers: { __args: Record<string, unknown> };
    };
    expect(userQuery.__args.input).toEqual({ id: "100" });
    expect(userQuery.followers.__args).toEqual({ first: 20, after: "some-cursor" });
    expect(validateOperation("query", callArg)).toEqual([]);
  });

  it("omits the cursor when not given", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: { followers: null } } });

    await loadFollowers("100");

    const callArg = mockAuthQuery.mock.calls[0][0] as Record<string, unknown>;
    const userQuery = callArg.user as { followers: { __args: Record<string, unknown> } };
    expect(userQuery.followers.__args).toEqual({ first: 20 });
  });
});

describe("loadFollowing", () => {
  it("returns the page of followed accounts", async () => {
    mockAuthQuery.mockResolvedValueOnce({
      data: {
        user: {
          following: {
            edges: [{ node: { id: "fr-2", following: followListUser } }],
            pageInfo: { hasNextPage: false, endCursor: "cursor-2" },
          },
        },
      },
    });

    const result = await loadFollowing("200");

    expect(result).toEqual({
      status: "loaded",
      items: [{ id: "fr-2", user: followListUser }],
      nextCursor: null,
    });
  });

  it("returns private when the list is hidden from the viewer", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: { following: null } } });

    const result = await loadFollowing("200");

    expect(result).toEqual({ status: "private" });
  });

  it("returns unavailable when the user is gone", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: null } });

    const result = await loadFollowing("200");

    expect(result).toEqual({ status: "unavailable" });
  });

  it("returns an error without asking the server for an empty user id", async () => {
    const result = await loadFollowing("");

    expect(result).toEqual({ status: "error" });
    expect(mockAuthQuery).not.toHaveBeenCalled();
  });

  it("returns an error on a GraphQL error", async () => {
    mockAuthQuery.mockResolvedValueOnce({
      data: null,
      errors: [{ message: "Forbidden" }],
    });

    const result = await loadFollowing("200");

    expect(result).toEqual({ status: "error" });
  });

  it("returns an error on a network error", async () => {
    mockAuthQuery.mockRejectedValueOnce(new Error("Network failure"));

    const result = await loadFollowing("200");

    expect(result).toEqual({ status: "error" });
  });

  it("asks for the user by id in a query the schema accepts", async () => {
    mockAuthQuery.mockResolvedValueOnce({ data: { user: { following: null } } });

    await loadFollowing("200", "page-cursor");

    const callArg = mockAuthQuery.mock.calls[0][0] as Record<string, unknown>;
    const userQuery = callArg.user as {
      __args: { input: { id: string } };
      following: { __args: Record<string, unknown> };
    };
    expect(userQuery.__args.input).toEqual({ id: "200" });
    expect(userQuery.following.__args).toEqual({ first: 20, after: "page-cursor" });
    expect(validateOperation("query", callArg)).toEqual([]);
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

