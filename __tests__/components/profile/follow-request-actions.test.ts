import { beforeEach, describe, it, expect, vi } from "vitest";
import { MutationErrorType } from "@/lib/graphql-result";
import { mutationErrorShape } from "../../helpers/mutation-error";
import { validateOperation } from "../../helpers/schema-contract";

const { mockAuthMutate } = vi.hoisted(() => ({
  mockAuthMutate: vi.fn(),
}));

vi.mock("@/lib/graphql-request", () => ({
  authMutate: mockAuthMutate,
}));

vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { refresh } from "next/cache";
import {
  approveFollowRequest,
  declineFollowRequest,
  cancelFollowRequest,
} from "@/components/profile/follow-request-actions";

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

function getMutationInput(key: string): Record<string, unknown> {
  const callArg = mockAuthMutate.mock.calls[0][0] as Record<string, unknown>;
  return (callArg[key] as { __args: { input: Record<string, unknown> } }).__args
    .input;
}

const actions = [
  {
    name: "approveFollowRequest",
    fn: approveFollowRequest,
    key: "approveFollowRequest",
    successTypeName: "ApproveFollowRequestResponse",
    successFields: { follow: { id: "follow-1" } },
    unionErrors: [
      { type: "FollowRequestNotFoundError", message: "Follow request not found" },
    ],
    unexpectedMessage: "Failed to approve follow request",
  },
  {
    name: "declineFollowRequest",
    fn: declineFollowRequest,
    key: "declineFollowRequest",
    successTypeName: "DeclineFollowRequestResponse",
    successFields: { id: "req-2" },
    unionErrors: [
      { type: "FollowRequestNotFoundError", message: "Follow request not found" },
    ],
    unexpectedMessage: "Failed to decline follow request",
  },
  {
    name: "cancelFollowRequest",
    fn: cancelFollowRequest,
    key: "cancelFollowRequest",
    successTypeName: "CancelFollowRequestResponse",
    successFields: { id: "req-3" },
    unionErrors: [
      { type: "FollowRequestNotFoundError", message: "Follow request not found" },
    ],
    unexpectedMessage: "Failed to cancel follow request",
  },
] as const;

beforeEach(() => vi.clearAllMocks());

describe.each(actions)(
  "$name",
  ({ fn, key, successTypeName, successFields, unionErrors, unexpectedMessage }) => {
    it("returns success on successful mutation", async () => {
      mockMutateSuccess(key, successTypeName, successFields);

      const result = await fn("req-1");

      expect(result).toEqual({ success: true });
    });

    it("passes requestId in mutation input", async () => {
      mockMutateSuccess(key, successTypeName, successFields);

      await fn("req-abc");

      expect(getMutationInput(key)).toEqual({ requestId: "req-abc" });
    });

    it("sends a mutation the schema accepts", async () => {
      mockMutateSuccess(key, successTypeName, successFields);

      await fn("req-1");

      expect(validateOperation("mutation", mockAuthMutate.mock.calls[0][0])).toEqual([]);
    });

    it("returns GRAPHQL_ERROR on top-level GraphQL errors", async () => {
      mockMutateGraphqlError("Unauthorized");

      const result = await fn("req-1");

      expect(result).toEqual({
        success: false,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: "Unauthorized",
      });
    });

    it.each([...unionErrors])(
      "returns $type on union error",
      async ({ type, message }) => {
        mockMutateUnionError(key, type, message);

        const result = await fn("req-1");

        expect(result).toEqual(mutationErrorShape(type, message));
      },
    );

    it("returns UNEXPECTED_ERROR on network failure", async () => {
      mockAuthMutate.mockRejectedValueOnce(new Error("Network failure"));

      const result = await fn("req-1");

      expect(result).toEqual({
        success: false,
        errorType: MutationErrorType.UNEXPECTED_ERROR,
        message: unexpectedMessage,
      });
    });
  },
);

describe.each(actions.filter(({ name }) => name !== "cancelFollowRequest"))(
  "$name and the page",
  ({ fn, key, successTypeName, successFields }) => {
    it("reads the page again when it worked, and not when it did not", async () => {
      mockMutateUnionError(key, "FollowRequestNotFoundError", "Follow request not found");
      await fn("req-1");
      mockMutateGraphqlError("Unauthorized");
      await fn("req-1");
      mockAuthMutate.mockRejectedValueOnce(new Error("Network failure"));
      await fn("req-1");
      expect(refresh).not.toHaveBeenCalled();

      mockMutateSuccess(key, successTypeName, successFields);
      await fn("req-1");
      expect(refresh).toHaveBeenCalledOnce();
    });
  },
);

describe("cancelFollowRequest and the page", () => {
  it("cancelling leaves the page alone", async () => {
    mockMutateSuccess("cancelFollowRequest", "CancelFollowRequestResponse", { id: "req-3" });

    expect(await cancelFollowRequest("req-3")).toEqual({ success: true });
    expect(refresh).not.toHaveBeenCalled();
  });
});
