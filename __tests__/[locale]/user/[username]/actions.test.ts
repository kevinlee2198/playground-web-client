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
import { updateUser } from "@/app/[locale]/user/[username]/actions";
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

function mockMutateNetworkError() {
  mockAuthMutate.mockRejectedValueOnce(new Error("Network failure"));
}

function getMutationInput(key: string): Record<string, unknown> {
  const callArg = mockAuthMutate.mock.calls[0][0] as Record<string, unknown>;
  return (callArg[key] as { __args: { input: Record<string, unknown> } }).__args.input;
}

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

