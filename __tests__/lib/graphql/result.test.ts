import { describe, expect, it } from "vitest";
import { ErrorClassification } from "@/lib/graphql-error-classification";
import { MutationErrorType } from "@/lib/graphql-result";
import type { GraphQLError, GraphQLResult } from "@/lib/graphql/request";
import { mutationResult, mutationUnion } from "@/lib/graphql/result";
import { mutationErrorShape } from "../../helpers/mutation-error";

type Upload = {
  requestUpload:
    | { __typename: "RequestUploadResponse"; url: string }
    | { __typename: "RateLimitedError"; message: string; retryAfterSeconds: number }
    | { __typename: "InvalidInputError"; message: string; field: string | null; code: string }
    | { __typename: "InsufficientRoleError"; message: string; authorizationErrorType: string };
};

type Unmarked = {
  updateGame:
    | { __typename: "UpdateGameResponse"; id: string }
    | { __typename: "InsufficientRoleError"; message: string };
};

type Follow = {
  followUser:
    | { __typename: "FollowUserResponse"; user: { id: string } }
    | { __typename: "FollowRequestSentResponse"; followRequest: { id: string } }
    | { __typename: "UserNotFoundError"; message: string };
};

function graphQLError(classification: ErrorClassification): GraphQLError {
  return { message: "boom", locations: [], path: [], extensions: { classification } };
}

const uploadResult = (response: GraphQLResult<Upload>) =>
  mutationResult(response, "requestUpload", "RequestUploadResponse");

describe("mutationResult", () => {
  it("returns the typed success member", () => {
    const requestUpload = { __typename: "RequestUploadResponse", url: "u" } as const;
    const result = uploadResult({ data: { requestUpload } });

    expect(result).toEqual({ success: true, data: requestUpload });
    expect(result.success && result.data.url).toBe("u");
  });

  it("returns the flat fields and the typed member the server sent", () => {
    const requestUpload = {
      __typename: "RateLimitedError",
      message: "slow down",
      retryAfterSeconds: 30,
    } as const;
    const result = uploadResult({ data: { requestUpload } });

    expect(result).toEqual({
      ...mutationErrorShape("RateLimitedError", "slow down"),
      error: requestUpload,
    });
    if (!result.success && result.error?.__typename === "RateLimitedError") {
      const seconds: number = result.error.retryAfterSeconds;
      expect(seconds).toBe(30);
    }
  });

  it("carries the field and the code of an InvalidInputError", () => {
    expect(
      uploadResult({
        data: {
          requestUpload: {
            __typename: "InvalidInputError",
            message: "bad",
            field: "size",
            code: "TOO_LARGE",
          },
        },
      }),
    ).toMatchObject({ field: "size", code: "TOO_LARGE", isAuthorizationError: false });
  });

  it("marks an authorization error", () => {
    expect(
      uploadResult({
        data: {
          requestUpload: {
            __typename: "InsufficientRoleError",
            message: "no",
            authorizationErrorType: "InsufficientRoleError",
          },
        },
      }),
    ).toMatchObject({ errorType: "InsufficientRoleError", isAuthorizationError: true });
  });

  it("refuses a union it cannot read completely", () => {
    const misuse = (
      upload: GraphQLResult<Upload>,
      follow: GraphQLResult<Follow>,
      unmarked: GraphQLResult<Unmarked>,
    ) => {
      // @ts-expect-error the union has no such member
      mutationResult(upload, "requestUpload", "UploadResponse");
      // @ts-expect-error a second success has no message
      mutationResult(follow, "followUser", "FollowUserResponse");
      // @ts-expect-error an authorization error was selected without authorizationErrorType
      mutationResult(unmarked, "updateGame", "UpdateGameResponse");
    };
    expect(misuse).toBeTypeOf("function");
  });
});

describe("mutationUnion", () => {
  it("returns the union for a switch", () => {
    const followUser = {
      __typename: "FollowRequestSentResponse",
      followRequest: { id: "1" },
    } as const;

    expect(
      mutationUnion<"followUser", Follow["followUser"]>({ data: { followUser } }, "followUser"),
    ).toEqual({ success: true, union: followUser });
  });

  it("fails on any request error, even with data", () => {
    const response: GraphQLResult<Follow> = {
      data: { followUser: { __typename: "FollowUserResponse", user: { id: "1" } } },
      errors: [graphQLError(ErrorClassification.BAD_REQUEST)],
    };

    expect(mutationUnion(response, "followUser")).toEqual({
      ...mutationErrorShape(MutationErrorType.GRAPHQL_ERROR, "boom"),
      error: null,
    });
  });

  it("marks a FORBIDDEN request error as an authorization error", () => {
    const response: GraphQLResult<Follow> = {
      data: null,
      errors: [graphQLError(ErrorClassification.FORBIDDEN)],
    };

    expect(mutationUnion(response, "followUser")).toMatchObject({ isAuthorizationError: true });
  });

  it("fails when the server sends neither data nor errors", () => {
    expect(mutationUnion<"followUser", Follow["followUser"]>({ data: null }, "followUser")).toEqual({
      ...mutationErrorShape(MutationErrorType.UNEXPECTED_ERROR, "Unexpected response"),
      error: null,
    });
  });
});
